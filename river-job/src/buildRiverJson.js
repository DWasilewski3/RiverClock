"use strict";

const {
  STEADY_THRESHOLD_FT,
  TREND_WINDOW_MS,
  TARGET_POINT_COUNT,
} = require("./config");

function round2(value) {
  return Number(value.toFixed(2));
}

function parameterCode(series) {
  const codes = series && series.variable && series.variable.variableCode;
  if (!Array.isArray(codes) || codes.length === 0 || !codes[0].value) return null;
  return String(codes[0].value);
}

function parseSeriesPoints(series) {
  const noDataValue = Number(series.variable && series.variable.noDataValue);
  const unit = (series.variable && series.variable.unit && series.variable.unit.unitCode) || "";
  const raw = series.values && series.values[0] && series.values[0].value;
  const code = parameterCode(series);
  if (!Array.isArray(raw) || raw.length === 0) {
    return { ok: false, error: "USGS series is empty", parameterCode: code, unit, noDataValue, points: [] };
  }
  const points = [];
  for (const row of raw) {
    const value = Number(row.value);
    if (!Number.isFinite(value)) continue;
    if (Number.isFinite(noDataValue) && value === noDataValue) continue;
    if (!row.dateTime || Number.isNaN(Date.parse(row.dateTime))) continue;
    const qualifier = Array.isArray(row.qualifiers) ? row.qualifiers.join(",") : "";
    points.push({ t: row.dateTime, v: round2(value), qualifier });
  }
  points.sort((a, b) => Date.parse(a.t) - Date.parse(b.t));
  if (points.length === 0) {
    return { ok: false, error: "USGS series has no usable gage height values", parameterCode: code, unit, noDataValue, points: [] };
  }
  return { ok: true, parameterCode: code, unit, noDataValue, points };
}

function parseUsgs(payload) {
  const seriesList = payload && payload.value && payload.value.timeSeries;
  if (!Array.isArray(seriesList) || seriesList.length === 0) {
    return { ok: false, error: "USGS response has no time series", points: [], parameters: {} };
  }

  const parameters = {};
  for (const series of seriesList) {
    const parsed = parseSeriesPoints(series);
    if (parsed.parameterCode && parsed.ok) {
      parameters[parsed.parameterCode] = { unit: parsed.unit, points: parsed.points };
    }
  }

  const series = seriesList[0];
  const stationName = series.sourceInfo && series.sourceInfo.siteName ? series.sourceInfo.siteName : null;
  const siteCode = series.sourceInfo && series.sourceInfo.siteCode && series.sourceInfo.siteCode[0];
  const siteId = siteCode && siteCode.value ? siteCode.value : null;
  const first = parseSeriesPoints(series);
  const base = {
    stationName,
    siteId,
    unit: first.unit || "ft",
    noDataValue: first.noDataValue,
    points: first.points,
    parameters,
  };
  if (!first.ok) return { ok: false, error: first.error, ...base };
  return { ok: true, ...base };
}

function celsiusToFahrenheit(value) {
  return round2(value * 9 / 5 + 32);
}

function temperatureToFahrenheit(points, unit) {
  const code = String(unit || "").toLowerCase();
  const alreadyF = code.includes("f") && !code.includes("c");
  return points.map((point) => ({
    t: point.t,
    v: alreadyF ? point.v : celsiusToFahrenheit(point.v),
  }));
}

// Full series for the on-TV chart. Gage height stays in feet. Water
// temperature is stored in Fahrenheit. Discharge stays in ft3/s.
function buildDisplayRiver(payload, { generatedAt = new Date().toISOString() } = {}) {
  const parsed = parseUsgs(payload);
  const parameters = parsed.parameters || {};
  const gage = parameters["00065"] || (parsed.ok ? { unit: parsed.unit, points: parsed.points } : null);
  if (!gage || !Array.isArray(gage.points) || gage.points.length === 0) {
    return {
      generatedAt,
      stationName: parsed.stationName || null,
      siteId: parsed.siteId || null,
      latest: null,
      trend: null,
      trendDeltaFt: null,
      points: [],
      discharge: [],
      waterTemperature: [],
      error: parsed.error || "USGS response has no gage height",
    };
  }
  const trend = computeTrend(gage.points);
  const latest = gage.points[gage.points.length - 1];
  const discharge = parameters["00060"];
  const temperature = parameters["00010"];
  return {
    generatedAt,
    stationName: parsed.stationName,
    siteId: parsed.siteId,
    latest: {
      value: latest.v,
      unit: gage.unit || "ft",
      time: latest.t,
      qualifier: latest.qualifier,
    },
    trend: trend.trend,
    trendDeltaFt: trend.trendDeltaFt,
    points: gage.points.map(({ t, v }) => ({ t, v })),
    discharge: discharge ? discharge.points.map(({ t, v }) => ({ t, v })) : [],
    waterTemperature: temperature ? temperatureToFahrenheit(temperature.points, temperature.unit) : [],
  };
}

function computeTrend(points, threshold = STEADY_THRESHOLD_FT) {
  if (!Array.isArray(points) || points.length === 0) {
    return { trend: null, trendDeltaFt: null, error: "No points for trend" };
  }
  const latest = points[points.length - 1];
  const target = Date.parse(latest.t) - TREND_WINDOW_MS;
  let reference = null;
  for (const point of points) {
    if (Date.parse(point.t) <= target) reference = point;
    else break;
  }
  if (!reference) reference = points[0];
  const trendDeltaFt = round2(latest.v - reference.v);
  let trend = "steady";
  if (trendDeltaFt > threshold) trend = "rising";
  else if (trendDeltaFt < -threshold) trend = "falling";
  return {
    trend,
    trendDeltaFt,
    referenceTime: reference.t,
    referenceValue: reference.v,
  };
}

// Largest-Triangle-Three-Buckets. Always keeps the first and last points.
function lttb(data, threshold) {
  const count = data.length;
  if (threshold >= count || threshold < 3) return data.slice();

  const sampled = [data[0]];
  const bucketSize = (count - 2) / (threshold - 2);
  let previousIndex = 0;

  for (let i = 0; i < threshold - 2; i += 1) {
    const avgStart = Math.floor((i + 1) * bucketSize) + 1;
    let avgEnd = Math.floor((i + 2) * bucketSize) + 1;
    if (avgEnd > count) avgEnd = count;

    let avgX = 0;
    let avgY = 0;
    let avgCount = 0;
    for (let j = avgStart; j < avgEnd; j += 1) {
      avgX += Date.parse(data[j].t);
      avgY += data[j].v;
      avgCount += 1;
    }
    if (avgCount > 0) {
      avgX /= avgCount;
      avgY /= avgCount;
    }

    const rangeStart = Math.floor(i * bucketSize) + 1;
    let rangeEnd = Math.floor((i + 1) * bucketSize) + 1;
    if (rangeEnd > count - 1) rangeEnd = count - 1;

    const pointAX = Date.parse(data[previousIndex].t);
    const pointAY = data[previousIndex].v;
    let maxArea = -1;
    let nextIndex = rangeStart;
    for (let j = rangeStart; j < rangeEnd; j += 1) {
      const area = Math.abs(
        (pointAX - avgX) * (data[j].v - pointAY) - (pointAX - Date.parse(data[j].t)) * (avgY - pointAY)
      );
      if (area > maxArea) {
        maxArea = area;
        nextIndex = j;
      }
    }
    sampled.push(data[nextIndex]);
    previousIndex = nextIndex;
  }

  sampled.push(data[count - 1]);
  return sampled;
}

function extreme(points, pickMin) {
  let chosen = points[0];
  for (const point of points) {
    if (pickMin ? point.v < chosen.v : point.v > chosen.v) chosen = point;
  }
  return chosen;
}

function downsample(points, target = TARGET_POINT_COUNT) {
  if (!Array.isArray(points) || points.length === 0) return [];
  const sampled = lttb(points, target);
  const required = [points[0], points[points.length - 1], extreme(points, true), extreme(points, false)];
  const seen = new Set(sampled.map((point) => point.t));
  for (const point of required) {
    if (!seen.has(point.t)) {
      sampled.push(point);
      seen.add(point.t);
    }
  }
  sampled.sort((a, b) => Date.parse(a.t) - Date.parse(b.t));
  return sampled;
}

function buildRiverJson(payload, { generatedAt = new Date().toISOString(), targetPoints = TARGET_POINT_COUNT } = {}) {
  const parsed = parseUsgs(payload);
  if (!parsed.ok) {
    return {
      generatedAt,
      stationName: parsed.stationName || null,
      siteId: parsed.siteId || null,
      latest: null,
      trend: null,
      trendDeltaFt: null,
      points: [],
      error: parsed.error,
    };
  }

  const trend = computeTrend(parsed.points);
  const latest = parsed.points[parsed.points.length - 1];
  return {
    generatedAt,
    stationName: parsed.stationName,
    siteId: parsed.siteId,
    latest: {
      value: latest.v,
      unit: parsed.unit,
      time: latest.t,
      qualifier: latest.qualifier,
    },
    trend: trend.trend,
    trendDeltaFt: trend.trendDeltaFt,
    points: downsample(parsed.points, targetPoints).map(({ t, v }) => ({ t, v })),
  };
}

function assertPublishable(river) {
  if (!river || river.error || !river.latest || !Array.isArray(river.points) || river.points.length === 0) {
    const error = new Error(river && river.error ? river.error : "Refusing to publish empty river data");
    error.code = "EMPTY_RIVER";
    throw error;
  }
}

module.exports = {
  round2,
  parseUsgs,
  buildDisplayRiver,
  celsiusToFahrenheit,
  computeTrend,
  downsample,
  buildRiverJson,
  assertPublishable,
};
