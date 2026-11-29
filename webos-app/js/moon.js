// Moon phase for the gage, drawn in the app. Illumination follows the same
// low-precision lunar theory used by SunCalc (Meeus), which keeps the
// terminator within about a degree. Northern view: waxing is lit on the right.
var RC_MOON_RAD = Math.PI / 180;

function rcMoonIllumination(ms) {
  var jd = ms / 86400000 - 0.5 + 2440588;
  var d = jd - 2451545;
  var e = RC_MOON_RAD * 23.4397;

  function rightAscension(l, b) {
    return Math.atan2(Math.sin(l) * Math.cos(e) - Math.tan(b) * Math.sin(e), Math.cos(l));
  }
  function declination(l, b) {
    return Math.asin(Math.sin(b) * Math.cos(e) + Math.cos(b) * Math.sin(e) * Math.sin(l));
  }

  var sunAnomaly = RC_MOON_RAD * (357.5291 + 0.98560028 * d);
  var sunCenter = RC_MOON_RAD * (
    1.9148 * Math.sin(sunAnomaly) +
    0.02 * Math.sin(2 * sunAnomaly) +
    0.0003 * Math.sin(3 * sunAnomaly)
  );
  var sunLon = sunAnomaly + sunCenter + RC_MOON_RAD * 102.9372 + Math.PI;
  var sunDec = declination(sunLon, 0);
  var sunRa = rightAscension(sunLon, 0);

  var moonLon = RC_MOON_RAD * (218.316 + 13.176396 * d);
  var moonAnomaly = RC_MOON_RAD * (134.963 + 13.064993 * d);
  var moonLatArg = RC_MOON_RAD * (93.272 + 13.229350 * d);
  var moonLambda = moonLon + RC_MOON_RAD * 6.289 * Math.sin(moonAnomaly);
  var moonBeta = RC_MOON_RAD * 5.128 * Math.sin(moonLatArg);
  var moonDist = 385001 - 20905 * Math.cos(moonAnomaly);
  var moonDec = declination(moonLambda, moonBeta);
  var moonRa = rightAscension(moonLambda, moonBeta);

  var cosPhi = Math.sin(sunDec) * Math.sin(moonDec) +
    Math.cos(sunDec) * Math.cos(moonDec) * Math.cos(sunRa - moonRa);
  if (cosPhi > 1) cosPhi = 1;
  if (cosPhi < -1) cosPhi = -1;
  var phi = Math.acos(cosPhi);
  var inc = Math.atan2(149598000 * Math.sin(phi), moonDist - 149598000 * Math.cos(phi));
  var angle = Math.atan2(
    Math.cos(sunDec) * Math.sin(sunRa - moonRa),
    Math.sin(sunDec) * Math.cos(moonDec) - Math.cos(sunDec) * Math.sin(moonDec) * Math.cos(sunRa - moonRa)
  );
  var phase = 0.5 + 0.5 * inc * (angle < 0 ? -1 : 1) / Math.PI;
  phase = phase - Math.floor(phase);
  return {
    phase: phase,
    fraction: (1 + Math.cos(inc)) / 2
  };
}

function rcMoonStageName(phase) {
  var p = phase - Math.floor(phase);
  if (p < 0.03 || p >= 0.97) return "New moon";
  if (p < 0.22) return "Waxing crescent";
  if (p < 0.28) return "First quarter";
  if (p < 0.47) return "Waxing gibbous";
  if (p < 0.53) return "Full moon";
  if (p < 0.72) return "Waning gibbous";
  if (p < 0.78) return "Last quarter";
  return "Waning crescent";
}

function rcMoonLitPath(phase, cx, cy, r) {
  var p = phase - Math.floor(phase);
  var waxing = p <= 0.5;
  var mag = Math.cos(2 * Math.PI * p);
  var steps = 90;
  var parts = [];
  var i;
  var a;
  var y;
  var half;
  function add(x, yy, first) {
    parts.push((first ? "M" : "L") + x.toFixed(2) + " " + yy.toFixed(2));
  }
  for (i = 0; i <= steps; i += 1) {
    a = (waxing ? 1 : -1) * Math.PI * i / steps;
    add(cx + r * Math.sin(a), cy - r * Math.cos(a), i === 0);
  }
  for (i = steps; i >= 0; i -= 1) {
    a = (waxing ? 1 : -1) * Math.PI * i / steps;
    y = cy - r * Math.cos(a);
    half = Math.sqrt(Math.max(0, r * r - (y - cy) * (y - cy)));
    add(cx + (waxing ? mag : -mag) * half, y, false);
  }
  parts.push("Z");
  return parts.join(" ");
}

// Fixed on the disk so they stay put as the phase changes. Clipped to the lit face.
var RC_MOON_CRATERS = [
  [36, 34, 6.2],
  [57, 41, 4.6],
  [43, 57, 4],
  [64, 61, 3],
  [30, 49, 2.6],
  [51, 28, 2.3],
  [68, 47, 2.1],
  [40, 69, 2.5],
  [55, 52, 1.7]
];

function rcMoonCraterMarks() {
  var marks = "";
  var i;
  for (i = 0; i < RC_MOON_CRATERS.length; i += 1) {
    var x = RC_MOON_CRATERS[i][0];
    var y = RC_MOON_CRATERS[i][1];
    var r = RC_MOON_CRATERS[i][2];
    marks += '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="#efe6d6" stroke="#b7aa96" stroke-width="0.7"></circle>';
    marks += '<circle cx="' + (x + r * 0.18).toFixed(2) + '" cy="' + (y + r * 0.16).toFixed(2) + '" r="' + (r * 0.55).toFixed(2) + '" fill="#d9cdb8"></circle>';
  }
  return marks;
}

function rcNormDegrees(value) {
  var turns = value % 360;
  if (turns < 0) turns += 360;
  return turns;
}

// Official sunrise and sunset for one Detroit civil date, in UTC milliseconds.
// NOAA solar-elevation method, zenith 90.833 degrees.
function rcSolarUtcMs(year, month, day, rise) {
  var lat = RC_CONFIG.latitude;
  var lon = RC_CONFIG.longitude;
  var n1 = Math.floor(275 * month / 9);
  var n2 = Math.floor((month + 9) / 12);
  var n3 = 1 + Math.floor((year - 4 * Math.floor(year / 4) + 2) / 3);
  var n = n1 - n2 * n3 + day - 30;
  var lngHour = lon / 15;
  var t = n + ((rise ? 6 : 18) - lngHour) / 24;
  var anomaly = (0.9856 * t) - 3.289;
  var lonSun = rcNormDegrees(
    anomaly +
    1.916 * Math.sin(anomaly * RC_MOON_RAD) +
    0.020 * Math.sin(2 * anomaly * RC_MOON_RAD) +
    282.634
  );
  var ra = rcNormDegrees(Math.atan(0.91764 * Math.tan(lonSun * RC_MOON_RAD)) * 180 / Math.PI);
  var lonQuad = Math.floor(lonSun / 90) * 90;
  var raQuad = Math.floor(ra / 90) * 90;
  ra = (ra + (lonQuad - raQuad)) / 15;
  var sinDec = 0.39782 * Math.sin(lonSun * RC_MOON_RAD);
  var cosDec = Math.cos(Math.asin(sinDec));
  var cosH = (Math.cos(90.833 * RC_MOON_RAD) - sinDec * Math.sin(lat * RC_MOON_RAD)) /
    (cosDec * Math.cos(lat * RC_MOON_RAD));
  if (cosH > 1 || cosH < -1) return 0;
  var hourAngle = (rise ? 360 - Math.acos(cosH) * 180 / Math.PI : Math.acos(cosH) * 180 / Math.PI) / 15;
  var ut = hourAngle + ra - (0.06571 * t) - 6.622 - lngHour;
  while (ut < 0) ut += 24;
  while (ut >= 24) ut -= 24;
  var hours = Math.floor(ut);
  var minutes = Math.floor((ut - hours) * 60);
  var seconds = Math.round(((ut - hours) * 60 - minutes) * 60);
  return Date.UTC(year, month - 1, day, hours, minutes, seconds);
}

function rcDetroitCivil(ms) {
  var parts = new Intl.DateTimeFormat("en-US", {
    timeZone: RC_CONFIG.timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(new Date(ms));
  var civil = { year: 0, month: 0, day: 0 };
  var i;
  for (i = 0; i < parts.length; i += 1) {
    if (parts[i].type === "year") civil.year = Number(parts[i].value);
    if (parts[i].type === "month") civil.month = Number(parts[i].value);
    if (parts[i].type === "day") civil.day = Number(parts[i].value);
  }
  return civil;
}

function rcCivilPlusDays(civil, days) {
  var shifted = new Date(Date.UTC(civil.year, civil.month - 1, civil.day + days));
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate()
  };
}

function rcComputedSunEvents(ms) {
  var events = [];
  var start = rcDetroitCivil(ms);
  var offset;
  for (offset = 0; offset < 3; offset += 1) {
    var civil = rcCivilPlusDays(start, offset);
    var rise = rcSolarUtcMs(civil.year, civil.month, civil.day, true);
    var set = rcSolarUtcMs(civil.year, civil.month, civil.day, false);
    if (rise) events.push({ kind: "sunrise", ms: rise });
    if (set) events.push({ kind: "sunset", ms: set });
  }
  events.sort(function (a, b) { return a.ms - b.ms; });
  return events;
}

function rcWeatherSunEvents(data) {
  var events = [];
  var days = data && data.forecast ? data.forecast : [];
  var i;
  for (i = 0; i < days.length; i += 1) {
    var rise = days[i].sunrise ? rcIsoToUtcMs(days[i].sunrise) : 0;
    var set = days[i].sunset ? rcIsoToUtcMs(days[i].sunset) : 0;
    if (rise) events.push({ kind: "sunrise", ms: rise });
    if (set) events.push({ kind: "sunset", ms: set });
  }
  events.sort(function (a, b) { return a.ms - b.ms; });
  return events;
}

function rcNextSunEvent(events, ms) {
  var i;
  for (i = 0; i < events.length; i += 1) {
    if (events[i].ms > ms) return events[i];
  }
  return null;
}

function rcUpcomingSun(ms) {
  var weather = typeof rcWeatherState !== "undefined" && rcWeatherState ? rcWeatherState.data : null;
  return rcNextSunEvent(rcWeatherSunEvents(weather), ms) || rcNextSunEvent(rcComputedSunEvents(ms), ms);
}

function rcFormatUv(value) {
  var n = Number(value);
  if (!isFinite(n)) return "";
  return rcFormatNumber(n, n >= 10 ? 0 : 1);
}

function rcSunIcon() {
  var rays = "";
  var i;
  for (i = 0; i < 8; i += 1) {
    var angle = (Math.PI / 4) * i;
    var x1 = 50 + Math.cos(angle) * 36;
    var y1 = 50 + Math.sin(angle) * 36;
    var x2 = 50 + Math.cos(angle) * 46;
    var y2 = 50 + Math.sin(angle) * 46;
    rays += '<line x1="' + x1.toFixed(1) + '" y1="' + y1.toFixed(1) + '" x2="' + x2.toFixed(1) + '" y2="' + y2.toFixed(1) + '" stroke="#ffe082" stroke-width="3.5" stroke-linecap="round"></line>';
  }
  return '<svg class="moon-disc" viewBox="0 0 100 100" aria-hidden="true">' +
    rays +
    '<circle cx="50" cy="50" r="30" fill="#ffe082"></circle>' +
    "</svg>";
}

function rcMoonIcon(phase) {
  var lit = rcMoonLitPath(phase, 50, 50, 46);
  return '<svg class="moon-disc" viewBox="0 0 100 100" aria-hidden="true">' +
    "<defs><clipPath id=\"moon-lit\"><path d=\"" + lit + "\"></path></clipPath></defs>" +
    '<circle cx="50" cy="50" r="46" fill="#121820" stroke="#5c6570" stroke-width="1.5"></circle>' +
    '<path fill="#f4f0e6" d="' + lit + '"></path>' +
    '<g clip-path="url(#moon-lit)">' + rcMoonCraterMarks() + "</g>" +
    "</svg>";
}

function rcRenderMoon(ms) {
  var host = document.getElementById("moon");
  if (!host) return;
  var upcoming = rcUpcomingSun(ms);
  var daytime = upcoming && upcoming.kind === "sunset";
  var when = upcoming ? rcFormatDetroitClock(upcoming.ms) : "";
  var caption = upcoming ? (daytime ? "Sunset " : "Sunrise ") + when : "";
  var weather = typeof rcWeatherState !== "undefined" && rcWeatherState ? rcWeatherState.data : null;
  var uvText = rcFormatUv(weather && weather.uv);
  var illum = rcMoonIllumination(ms);
  var stage = rcMoonStageName(illum.phase);
  var title = daytime ? (uvText ? "UV " + uvText : "UV") : stage;
  var icon = daytime ? rcSunIcon() : rcMoonIcon(illum.phase);
  host.setAttribute("aria-label", caption ? title + ", " + caption : title);
  host.innerHTML = icon +
    '<div class="moon-name">' + title + "</div>" +
    '<div class="moon-event">' + caption + "</div>";
}
