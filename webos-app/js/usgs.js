// Turns a USGS instantaneous-values response into the display object
// rcParseRiver already renders. Matches river-job buildDisplayRiver.
// Gage height stays in feet. Discharge stays in cubic feet per second.
// Water temperature is stored in Fahrenheit.

var RC_USGS_TREND_WINDOW_MS = 3 * 60 * 60 * 1000;
var RC_USGS_STEADY_FT = 0.05;

function rcUsgsRound2(value) {
  return Number(Number(value).toFixed(2));
}

function rcUsgsParameterCode(series) {
  var codes = series && series.variable && series.variable.variableCode;
  if (!codes || !codes.length || !codes[0].value) return "";
  return String(codes[0].value);
}

function rcUsgsSeriesPoints(series) {
  var noDataValue = Number(series.variable && series.variable.noDataValue);
  var unit = (series.variable && series.variable.unit && series.variable.unit.unitCode) || "";
  var raw = series.values && series.values[0] && series.values[0].value;
  var code = rcUsgsParameterCode(series);
  if (!raw || !raw.length) {
    return { ok: false, error: "USGS series is empty", parameterCode: code, unit: unit, points: [] };
  }
  var points = [];
  for (var i = 0; i < raw.length; i += 1) {
    var row = raw[i];
    var value = Number(row.value);
    if (!isFinite(value)) continue;
    if (isFinite(noDataValue) && value === noDataValue) continue;
    if (!row.dateTime || isNaN(Date.parse(row.dateTime))) continue;
    var qualifier = "";
    if (row.qualifiers && row.qualifiers.length) qualifier = row.qualifiers.join(",");
    points.push({ t: row.dateTime, v: rcUsgsRound2(value), qualifier: qualifier });
  }
  points.sort(function (a, b) { return Date.parse(a.t) - Date.parse(b.t); });
  if (!points.length) {
    return { ok: false, error: "USGS series has no usable gage height values", parameterCode: code, unit: unit, points: [] };
  }
  return { ok: true, parameterCode: code, unit: unit, points: points };
}

function rcUsgsCelsiusToF(value) {
  return rcUsgsRound2(value * 9 / 5 + 32);
}

function rcUsgsTemperatureToF(points, unit) {
  var code = String(unit || "").toLowerCase();
  var alreadyF = code.indexOf("f") !== -1 && code.indexOf("c") === -1;
  var out = [];
  for (var i = 0; i < points.length; i += 1) {
    out.push({
      t: points[i].t,
      v: alreadyF ? points[i].v : rcUsgsCelsiusToF(points[i].v)
    });
  }
  return out;
}

function rcUsgsTrend(points) {
  var latest = points[points.length - 1];
  var target = Date.parse(latest.t) - RC_USGS_TREND_WINDOW_MS;
  var reference = null;
  for (var i = 0; i < points.length; i += 1) {
    if (Date.parse(points[i].t) <= target) reference = points[i];
    else break;
  }
  if (!reference) reference = points[0];
  var delta = rcUsgsRound2(latest.v - reference.v);
  var trend = "steady";
  if (delta > RC_USGS_STEADY_FT) trend = "rising";
  else if (delta < -RC_USGS_STEADY_FT) trend = "falling";
  return { trend: trend, trendDeltaFt: delta };
}

function rcUsgsPlainPoints(points) {
  var out = [];
  for (var i = 0; i < points.length; i += 1) out.push({ t: points[i].t, v: points[i].v });
  return out;
}

function rcParseUsgsDisplay(payload, generatedAt) {
  var when = generatedAt || new Date().toISOString();
  var empty = {
    generatedAt: when,
    stationName: null,
    siteId: null,
    latest: null,
    trend: null,
    trendDeltaFt: null,
    points: [],
    discharge: [],
    waterTemperature: [],
    error: "USGS response has no time series"
  };
  var parsed = payload;
  if (typeof payload === "string") {
    try {
      parsed = JSON.parse(payload);
    } catch (err) {
      empty.error = "Malformed JSON";
      return empty;
    }
  }
  var seriesList = parsed && parsed.value && parsed.value.timeSeries;
  if (!seriesList || !seriesList.length) return empty;

  var parameters = {};
  var first = null;
  for (var i = 0; i < seriesList.length; i += 1) {
    var series = rcUsgsSeriesPoints(seriesList[i]);
    if (i === 0) first = series;
    if (series.parameterCode && series.ok) {
      parameters[series.parameterCode] = { unit: series.unit, points: series.points };
    }
  }
  if (!first) first = { ok: false, error: empty.error, unit: "", points: [] };

  var stationName = null;
  var siteId = null;
  var source = seriesList[0].sourceInfo;
  if (source) {
    if (source.siteName) stationName = source.siteName;
    if (source.siteCode && source.siteCode[0] && source.siteCode[0].value) siteId = source.siteCode[0].value;
  }

  var gage = parameters["00065"] || (first.ok ? { unit: first.unit, points: first.points } : null);
  if (!gage || !gage.points || !gage.points.length) {
    empty.stationName = stationName;
    empty.siteId = siteId;
    empty.error = first.error || "USGS response has no gage height";
    return empty;
  }

  var trend = rcUsgsTrend(gage.points);
  var latest = gage.points[gage.points.length - 1];
  var discharge = parameters["00060"];
  var temperature = parameters["00010"];
  return {
    generatedAt: when,
    stationName: stationName,
    siteId: siteId,
    latest: {
      value: latest.v,
      unit: gage.unit || "ft",
      time: latest.t,
      qualifier: latest.qualifier
    },
    trend: trend.trend,
    trendDeltaFt: trend.trendDeltaFt,
    points: rcUsgsPlainPoints(gage.points),
    discharge: discharge ? rcUsgsPlainPoints(discharge.points) : [],
    waterTemperature: temperature ? rcUsgsTemperatureToF(temperature.points, temperature.unit) : []
  };
}
