// America/Detroit clock. Display uses Intl. Offset parsing matches
// river-job/src/detroitTime.js so a TV set to another zone still shows Detroit.

function rcDaysFromCivil(year, month, day) {
  var y = year;
  var m = month;
  if (m <= 2) {
    y -= 1;
    m += 9;
  } else {
    m -= 3;
  }
  var era = Math.floor(y / 400);
  var yoe = y - era * 400;
  var doy = Math.floor((153 * m + 2) / 5) + day - 1;
  var doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
  return era * 146097 + doe - 719468;
}

function rcCivilToUnix(year, month, day, hour, minute, second) {
  return rcDaysFromCivil(year, month, day) * 86400 + hour * 3600 + minute * 60 + second;
}

function rcNthWeekdayOfMonth(year, month, weekday, n) {
  var first = new Date(Date.UTC(year, month - 1, 1));
  var firstWeekday = first.getUTCDay();
  return 1 + ((weekday - firstWeekday + 7) % 7) + (n - 1) * 7;
}

function rcDstBoundsUtc(year) {
  var startDay = rcNthWeekdayOfMonth(year, 3, 0, 2);
  var endDay = rcNthWeekdayOfMonth(year, 11, 0, 1);
  return {
    start: Date.UTC(year, 2, startDay, 7, 0, 0) / 1000,
    end: Date.UTC(year, 10, endDay, 6, 0, 0) / 1000
  };
}

function rcDetroitOffsetSeconds(utcSeconds) {
  var year = new Date(utcSeconds * 1000).getUTCFullYear();
  var bounds = rcDstBoundsUtc(year);
  if (utcSeconds >= bounds.start && utcSeconds < bounds.end) return -4 * 3600;
  return -5 * 3600;
}

function rcParseIsoParts(iso) {
  if (typeof iso !== "string" || iso.length < 16) return null;
  var year = Number(iso.slice(0, 4));
  var month = Number(iso.slice(5, 7));
  var day = Number(iso.slice(8, 10));
  var hour = Number(iso.slice(11, 13));
  var minute = Number(iso.slice(14, 16));
  var second = 0;
  if (iso.length >= 19 && iso.charAt(16) === ":") second = Number(iso.slice(17, 19));
  if (![year, month, day, hour, minute, second].every(isFinite)) return null;
  return { year: year, month: month, day: day, hour: hour, minute: minute, second: second };
}

function rcHasZone(iso) {
  return /(?:Z|[+-]\d{2}(?::?\d{2})?)$/i.test(iso);
}

function rcConfiguredTimeZone() {
  var zone = typeof RC_CONFIG !== "undefined" && RC_CONFIG.timeZone;
  return zone || "America/Detroit";
}

// Offset of a timezone at a UTC instant, in milliseconds. Positive when the
// wall clock is ahead of UTC.
function rcZoneOffsetMs(timeZone, utcMs) {
  var dtf = new Intl.DateTimeFormat("en-US", {
    timeZone: timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit"
  });
  var map = {};
  var pieces = dtf.formatToParts(new Date(utcMs));
  for (var i = 0; i < pieces.length; i += 1) {
    if (pieces[i].type !== "literal") map[pieces[i].type] = Number(pieces[i].value);
  }
  var hour = map.hour;
  var day = map.day;
  if (hour === 24) {
    hour = 0;
    day += 1;
  }
  var asUtc = Date.UTC(map.year, map.month - 1, day, hour, map.minute, map.second);
  return asUtc - utcMs;
}

// Wall time with no offset, interpreted in the saved timezone.
// America/Detroit keeps the same Eastern rules as the gage file.
function rcWallToUtcMs(parts) {
  var zone = rcConfiguredTimeZone();
  if (zone === "America/Detroit") {
    var wall = rcCivilToUnix(parts.year, parts.month, parts.day, parts.hour, parts.minute, parts.second);
    var asEst = wall + 5 * 3600;
    if (rcDetroitOffsetSeconds(asEst) === -5 * 3600) return asEst * 1000;
    var asEdt = wall + 4 * 3600;
    if (rcDetroitOffsetSeconds(asEdt) === -4 * 3600) return asEdt * 1000;
    return asEst * 1000;
  }
  var utcGuess = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second);
  var corrected = utcGuess - rcZoneOffsetMs(zone, utcGuess);
  return utcGuess - rcZoneOffsetMs(zone, corrected);
}

// ISO with an offset, or Open-Meteo wall time with no offset.
// Returns Unix milliseconds, or 0 when the string cannot be read.
function rcIsoToUtcMs(iso) {
  if (typeof iso !== "string" || iso.length < 16) return 0;
  if (rcHasZone(iso)) {
    var parsed = Date.parse(iso);
    return isFinite(parsed) ? parsed : 0;
  }
  var parts = rcParseIsoParts(iso);
  if (!parts) return 0;
  return rcWallToUtcMs(parts);
}

function rcFormatDetroitClock(utcMs) {
  var parts = new Intl.DateTimeFormat("en-US", {
    timeZone: RC_CONFIG.timeZone,
    hour: "numeric",
    minute: "2-digit",
    hour12: true
  }).formatToParts(new Date(utcMs));
  var hour = "";
  var minute = "";
  var dayPeriod = "";
  for (var i = 0; i < parts.length; i += 1) {
    if (parts[i].type === "hour") hour = parts[i].value;
    if (parts[i].type === "minute") minute = parts[i].value;
    if (parts[i].type === "dayPeriod") dayPeriod = parts[i].value;
  }
  return hour + ":" + minute + " " + dayPeriod.toUpperCase();
}

function rcFormatDetroitDate(utcMs) {
  var parts = new Intl.DateTimeFormat("en-US", {
    timeZone: RC_CONFIG.timeZone,
    weekday: "long",
    month: "short",
    day: "numeric"
  }).formatToParts(new Date(utcMs));
  var weekday = "";
  var month = "";
  var day = "";
  for (var i = 0; i < parts.length; i += 1) {
    if (parts[i].type === "weekday") weekday = parts[i].value;
    if (parts[i].type === "month") month = parts[i].value;
    if (parts[i].type === "day") day = parts[i].value;
  }
  return weekday + ", " + month + " " + day;
}

function rcShortWeekdayFromIsoDate(isoDate) {
  if (typeof isoDate !== "string" || isoDate.length < 10) return "";
  var year = Number(isoDate.slice(0, 4));
  var month = Number(isoDate.slice(5, 7));
  var day = Number(isoDate.slice(8, 10));
  if (!isFinite(year) || !isFinite(month) || !isFinite(day)) return "";
  return new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    timeZone: "UTC"
  }).format(new Date(Date.UTC(year, month - 1, day)));
}

function rcFormatChartTick(utcMs) {
  var parts = new Intl.DateTimeFormat("en-US", {
    timeZone: RC_CONFIG.timeZone,
    weekday: "short",
    hour: "numeric",
    hour12: true
  }).formatToParts(new Date(utcMs));
  var weekday = "";
  var hour = "";
  var dayPeriod = "";
  for (var i = 0; i < parts.length; i += 1) {
    if (parts[i].type === "weekday") weekday = parts[i].value;
    if (parts[i].type === "hour") hour = parts[i].value;
    if (parts[i].type === "dayPeriod") dayPeriod = parts[i].value;
  }
  var suffix = dayPeriod ? dayPeriod.charAt(0).toLowerCase() : "";
  return weekday + " " + hour + suffix;
}

function rcFormatHourTick(utcMs) {
  var parts = new Intl.DateTimeFormat("en-US", {
    timeZone: RC_CONFIG.timeZone,
    hour: "numeric",
    hour12: true
  }).formatToParts(new Date(utcMs));
  var hour = "";
  var dayPeriod = "";
  for (var i = 0; i < parts.length; i += 1) {
    if (parts[i].type === "hour") hour = parts[i].value;
    if (parts[i].type === "dayPeriod") dayPeriod = parts[i].value;
  }
  var suffix = dayPeriod ? dayPeriod.charAt(0).toLowerCase() : "";
  return hour + suffix;
}

function rcDetroitSeconds(utcMs) {
  var parts = new Intl.DateTimeFormat("en-US", {
    timeZone: RC_CONFIG.timeZone,
    second: "numeric",
    hourCycle: "h23"
  }).formatToParts(new Date(utcMs));
  for (var i = 0; i < parts.length; i += 1) {
    if (parts[i].type === "second") return Number(parts[i].value);
  }
  return new Date(utcMs).getSeconds();
}
