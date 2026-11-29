var RC_GAP_MS = 72 * 60 * 1000;
var RC_MIN_Y_SPAN_FT = 0.5;
var RC_SVG = "http://www.w3.org/2000/svg";

var RC_PRECIP_COLORS = {
  rain: "#4fc3f7",
  showers: "#81d4fa",
  snow: "#eceff1",
  mixed: "#b39ddb"
};

function rcChartBounds(values, minSpan) {
  var nums = [];
  for (var i = 0; i < values.length; i += 1) {
    if (isFinite(values[i])) nums.push(values[i]);
  }
  if (!nums.length) return { min: 0, max: 1 };
  var min = Math.min.apply(null, nums);
  var max = Math.max.apply(null, nums);
  if (minSpan && max - min < minSpan) {
    var mid = (min + max) / 2;
    min = mid - minSpan / 2;
    max = mid + minSpan / 2;
  }
  var pad = (max - min) * 0.1;
  if (pad === 0) pad = 0.1;
  return { min: min - pad, max: max + pad };
}

function rcSvg(name, attrs) {
  var el = document.createElementNS(RC_SVG, name);
  if (attrs) {
    for (var key in attrs) {
      if (Object.prototype.hasOwnProperty.call(attrs, key) && attrs[key] != null) {
        el.setAttribute(key, String(attrs[key]));
      }
    }
  }
  return el;
}

function rcChartFrame(host, label) {
  host.textContent = "";
  var svg = rcSvg("svg", {
    viewBox: "0 0 640 300",
    role: "img",
    "aria-label": label
  });
  svg.className.baseVal = "chart-svg";
  host.appendChild(svg);
  return svg;
}

function rcAxisLabel(svg, x, y, text, anchor, fill) {
  var node = rcSvg("text", {
    x: x,
    y: y,
    fill: fill || "#9e9e9e",
    "font-size": "16",
    "font-family": "Helvetica, Arial, sans-serif",
    "text-anchor": anchor || "middle"
  });
  node.textContent = text;
  svg.appendChild(node);
}

function rcAddLegend(legend, swatchClass, text) {
  if (!legend) return;
  var item = document.createElement("span");
  item.className = "legend-item";
  var swatch = document.createElement("span");
  swatch.className = "swatch " + swatchClass;
  item.appendChild(swatch);
  item.appendChild(document.createTextNode(text));
  legend.appendChild(item);
}

function rcSegments(points) {
  var segments = [];
  var current = [];
  for (var i = 0; i < points.length; i += 1) {
    if (!points[i]) {
      if (current.length) segments.push(current);
      current = [];
      continue;
    }
    if (current.length) {
      var delta = Date.parse(points[i].t) - Date.parse(current[current.length - 1].t);
      if (isFinite(delta) && delta > RC_GAP_MS) {
        segments.push(current);
        current = [];
      }
    }
    current.push(points[i]);
  }
  if (current.length) segments.push(current);
  return segments;
}

function rcDrawLine(svg, segments, xOf, yOf, color, fill) {
  for (var s = 0; s < segments.length; s += 1) {
    var seg = segments[s];
    var line = "";
    for (var j = 0; j < seg.length; j += 1) {
      line += (j === 0 ? "M" : "L") + xOf(seg[j]).toFixed(1) + " " + yOf(Number(seg[j].v)).toFixed(1) + " ";
    }
    if (fill && seg.length) {
      var area = line + "L" + xOf(seg[seg.length - 1]).toFixed(1) + " " + fill.toFixed(1);
      area += " L" + xOf(seg[0]).toFixed(1) + " " + fill.toFixed(1) + " Z";
      svg.appendChild(rcSvg("path", { d: area, fill: "rgba(79, 195, 247, 0.18)" }));
    }
    svg.appendChild(rcSvg("path", {
      d: line,
      fill: "none",
      stroke: color,
      "stroke-width": "3",
      "stroke-linejoin": "round",
      "stroke-linecap": "round"
    }));
  }
}

// Discharge is already one reading every 15 minutes, and it holds a value for
// longer than half an hour. One averaged point per hour smooths those steps.
var RC_DISCHARGE_AVERAGE_MS = 60 * 60 * 1000;

function rcAverageBuckets(points, windowMs) {
  if (!points || points.length < 2) return points ? points.slice() : [];
  var averaged = [];
  var bucketStart = Date.parse(points[0].t);
  var sum = 0;
  var count = 0;
  var bucketTime = points[0].t;
  function flush() {
    if (!count) return;
    averaged.push({ t: bucketTime, v: Math.round((sum / count) * 100) / 100 });
    sum = 0;
    count = 0;
  }
  for (var i = 0; i < points.length; i += 1) {
    var ms = Date.parse(points[i].t);
    var sinceLast = count ? ms - Date.parse(bucketTime) : 0;
    if (count && (sinceLast > RC_GAP_MS || ms - bucketStart >= windowMs)) {
      flush();
      bucketStart = ms;
    }
    sum += Number(points[i].v);
    count += 1;
    bucketTime = points[i].t;
  }
  flush();
  return averaged;
}

function rcYOf(bounds, padT, plotH) {
  return function (value) {
    var p = (value - bounds.min) / (bounds.max - bounds.min || 1);
    return padT + (1 - p) * plotH;
  };
}

function rcRenderRiverChart(host, points, extras, legend) {
  if (!host) return;
  if (legend) legend.textContent = "";
  if (!points || !points.length) {
    host.textContent = "";
    var empty = document.createElement("div");
    empty.className = "chart-empty";
    empty.textContent = "No river data";
    host.appendChild(empty);
    return;
  }

  var values = [];
  for (var i = 0; i < points.length; i += 1) values.push(Number(points[i].v));
  var yBounds = rcChartBounds(values, RC_MIN_Y_SPAN_FT);
  var t0 = Date.parse(points[0].t);
  var t1 = Date.parse(points[points.length - 1].t);
  var span = t1 - t0 || 1;
  var padL = 58;
  var padR = 16;
  var padT = 14;
  var padB = 32;
  var width = 640;
  var height = 250;
  var plotW = width - padL - padR;
  var plotH = height - padT - padB;

  function xOf(point) {
    return padL + ((Date.parse(point.t) - t0) / span) * plotW;
  }
  var yOf = rcYOf(yBounds, padT, plotH);

  var svg = rcChartFrame(host, "7-day river history");
  svg.setAttribute("viewBox", "0 0 " + width + " " + height);

  for (var tick = 0; tick < 3; tick += 1) {
    var value = yBounds.min + ((yBounds.max - yBounds.min) * tick) / 2;
    var y = yOf(value);
    svg.appendChild(rcSvg("line", {
      x1: padL,
      x2: width - padR,
      y1: y,
      y2: y,
      stroke: "rgba(207, 216, 220, 0.16)",
      "stroke-width": "1"
    }));
    rcAxisLabel(svg, padL - 8, y + 5, rcFormatNumber(value, 2), "end");
  }

  var heightSegments = rcSegments(points);
  rcDrawLine(svg, heightSegments, xOf, yOf, "#4fc3f7", yOf(yBounds.min));
  var last = points[points.length - 1];
  svg.appendChild(rcSvg("circle", {
    cx: xOf(last).toFixed(1),
    cy: yOf(Number(last.v)).toFixed(1),
    r: "5",
    fill: "#4fc3f7"
  }));
  rcAddLegend(legend, "height", rcFormatNumber(last.v, 2) + " ft");

  var overlay = [
    { key: "discharge", color: "#ffb74d", swatch: "discharge", text: function (v) { return rcFormatNumber(v, 0) + " cfs"; } },
    { key: "waterTemperature", color: "#ef9a9a", swatch: "water", text: function (v) { return rcFormatNumber(v, 0) + "°"; } }
  ];
  var extra = extras || {};
  for (var e = 0; e < overlay.length; e += 1) {
    var spec = overlay[e];
    var series = extra[spec.key];
    if (!series || !series.length) continue;
    var drawn = spec.key === "discharge" ? rcAverageBuckets(series, RC_DISCHARGE_AVERAGE_MS) : series;
    var nums = [];
    for (var k = 0; k < drawn.length; k += 1) nums.push(Number(drawn[k].v));
    var scale = rcYOf(rcChartBounds(nums, 0), padT, plotH);
    rcDrawLine(svg, rcSegments(drawn), xOf, scale, spec.color, null);
    rcAddLegend(legend, spec.swatch, spec.text(series[series.length - 1].v));
  }

  var tickCount = 4;
  for (var n = 0; n < tickCount; n += 1) {
    var index = Math.round((points.length - 1) * n / (tickCount - 1));
    var point = points[index];
    var utc = rcIsoToUtcMs(point.t);
    rcAxisLabel(svg, xOf(point), height - 8, utc ? rcFormatChartTick(utc) : "", n === 0 ? "start" : (n === tickCount - 1 ? "end" : "middle"));
  }
}

function rcPrecipType(rain, showers, snow) {
  var liquid = (Number(rain) || 0) + (Number(showers) || 0);
  var snowAmount = Number(snow) || 0;
  if (snowAmount > 0 && liquid > 0) return "mixed";
  if (snowAmount > 0) return "snow";
  if ((Number(showers) || 0) > (Number(rain) || 0) && (Number(showers) || 0) > 0) return "showers";
  if (liquid > 0) return "rain";
  return "none";
}

function rcCodePrecipType(code) {
  var n = Number(code);
  if ((n >= 71 && n <= 77) || n === 85 || n === 86) return "snow";
  if ((n >= 51 && n <= 67) || (n >= 80 && n <= 82) || (n >= 95 && n <= 99)) return "rain";
  return "none";
}

function rcRenderPrecipChart(host, legend, series, mode) {
  if (!host) return;
  host.textContent = "";
  if (legend) legend.textContent = "";
  if (!series || !series.length) {
    var empty = document.createElement("div");
    empty.className = "chart-empty";
    empty.textContent = "No precipitation data";
    host.appendChild(empty);
    return;
  }

  var amounts = [];
  for (var i = 0; i < series.length; i += 1) amounts.push(Number(series[i].amount) || 0);
  var yMax = Math.max.apply(null, amounts);
  if (!isFinite(yMax) || yMax <= 0) yMax = mode === "daily" ? 100 : 0.1;
  yMax *= 1.1;

  var width = 640;
  var height = 250;
  var padL = 52;
  var padR = 54;
  var padT = 16;
  var padB = 32;
  var plotW = width - padL - padR;
  var plotH = height - padT - padB;
  var slot = plotW / series.length;
  var barW = Math.max(2, slot * 0.62);

  var svg = rcChartFrame(host, mode === "daily" ? "5-day precipitation type" : "24-hour precipitation type");
  svg.setAttribute("viewBox", "0 0 " + width + " " + height);

  var baseY = padT + plotH;
  svg.appendChild(rcSvg("line", {
    x1: padL,
    x2: width - padR,
    y1: baseY,
    y2: baseY,
    stroke: "rgba(207, 216, 220, 0.16)",
    "stroke-width": "1"
  }));
  rcAxisLabel(svg, padL - 8, padT + 6, rcFormatNumber(yMax / 1.1, mode === "daily" ? 0 : 2), "end");
  rcAxisLabel(svg, padL - 8, baseY, "0", "end");

  for (var b = 0; b < series.length; b += 1) {
    var amount = Number(series[b].amount) || 0;
    var type = series[b].type;
    if (amount <= 0 || !RC_PRECIP_COLORS[type]) continue;
    var barH = (amount / yMax) * plotH;
    var x = padL + b * slot + (slot - barW) / 2;
    svg.appendChild(rcSvg("rect", {
      x: x.toFixed(1),
      y: (baseY - barH).toFixed(1),
      width: barW.toFixed(1),
      height: Math.max(barH, 1).toFixed(1),
      fill: RC_PRECIP_COLORS[type],
      rx: "2"
    }));
  }

  var labelEvery = series.length > 8 ? 6 : 1;
  for (var n = 0; n < series.length; n += labelEvery) {
    var utc = rcIsoToUtcMs(series[n].time);
    if (!utc) continue;
    var label = series.length > 8 ? rcFormatHourTick(utc) : rcShortWeekdayFromIsoDate(series[n].time);
    rcAxisLabel(svg, padL + n * slot + slot / 2, height - 8, label, "middle");
  }

  if (mode === "hourly") {
    rcDrawForecastLines(svg, series, padL, slot, padT, plotH, height);
  }

  if (!legend) return;
  var names = ["rain", "showers", "snow", "mixed"];
  var titles = { rain: "Rain", showers: "Showers", snow: "Snow", mixed: "Mixed" };
  for (var c = 0; c < names.length; c += 1) rcAddLegend(legend, names[c], titles[names[c]]);
  var unit = document.createElement("span");
  unit.className = "legend-unit";
  unit.textContent = mode === "daily" ? "Chance %" : "Inches";
  legend.appendChild(unit);
  if (mode === "hourly") rcForecastLegend(legend, series);
}

function rcForecastSamples(series, key) {
  var samples = [];
  for (var i = 0; i < series.length; i += 1) {
    var value = Number(series[i][key]);
    if (!isFinite(value)) {
      samples.push(null);
    } else {
      samples.push({ i: i, v: value });
    }
  }
  return samples;
}

function rcDrawForecastLines(svg, series, padL, slot, padT, plotH, height) {
  var lines = [
    { key: "temp", color: "#ff8a65", text: function (v) { return rcFormatNumber(v, 0) + "°"; } },
    { key: "wind", color: "#aed581", text: function (v) { return rcFormatNumber(v, 0) + " mph"; } }
  ];
  var labels = [];
  for (var i = 0; i < lines.length; i += 1) {
    var spec = lines[i];
    var samples = rcForecastSamples(series, spec.key);
    var nums = [];
    for (var s = 0; s < samples.length; s += 1) if (samples[s]) nums.push(samples[s].v);
    if (!nums.length) continue;
    var yOf = rcYOf(rcChartBounds(nums, 0), padT, plotH);
    var segments = [];
    var current = [];
    var last = null;
    for (var p = 0; p < samples.length; p += 1) {
      if (!samples[p]) {
        if (current.length) segments.push(current);
        current = [];
        continue;
      }
      var point = { t: samples[p].i, v: samples[p].v };
      current.push(point);
      last = point;
    }
    if (current.length) segments.push(current);
    if (!last) continue;
    function xOf(point) {
      return padL + point.t * slot + slot / 2;
    }
    rcDrawLine(svg, segments, xOf, yOf, spec.color, null);
    labels.push({ x: xOf(last), y: yOf(last.v) - 8, text: spec.text(last.v), color: spec.color });
  }
  labels.sort(function (a, b) { return a.y - b.y; });
  for (var n = 1; n < labels.length; n += 1) {
    if (labels[n].y < labels[n - 1].y + 16) labels[n].y = labels[n - 1].y + 16;
  }
  for (var k = 0; k < labels.length; k += 1) {
    var y = labels[k].y;
    if (y < 14) y = 14;
    if (y > height - 40) y = height - 40;
    rcAxisLabel(svg, labels[k].x + 8, y, labels[k].text, "start", labels[k].color);
  }
}

function rcForecastLegend(legend, series) {
  var specs = [
    { key: "temp", swatch: "temp", text: function (v) { return rcFormatNumber(v, 0) + "°"; } },
    { key: "wind", swatch: "wind", text: function (v) { return rcFormatNumber(v, 0) + " mph"; } }
  ];
  for (var i = 0; i < specs.length; i += 1) {
    var latest = null;
    for (var s = series.length - 1; s >= 0; s -= 1) {
      var value = Number(series[s][specs[i].key]);
      if (isFinite(value)) {
        latest = value;
        break;
      }
    }
    if (latest === null) continue;
    rcAddLegend(legend, specs[i].swatch, specs[i].text(latest));
  }
}
