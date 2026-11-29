"use strict";

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const WEEKDAYS_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// Days from civil date to Unix epoch, Howard Hinnant's civil_from_days inverse.
// Month is 1-12. Valid for years this app cares about (1970-2099).
function daysFromCivil(year, month, day) {
  let y = year;
  let m = month;
  if (m <= 2) {
    y -= 1;
    m += 9;
  } else {
    m -= 3;
  }
  const era = Math.floor(y / 400);
  const yoe = y - era * 400;
  const doy = Math.floor((153 * m + 2) / 5) + day - 1;
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
  return era * 146097 + doe - 719468;
}

function civilToUnix(year, month, day, hour, minute, second) {
  return daysFromCivil(year, month, day) * 86400 + hour * 3600 + minute * 60 + second;
}

// Inverse of daysFromCivil. Used by the BrightScript port, which cannot call Date.
function civilFromDays(z) {
  let dayNumber = z + 719468;
  const era = Math.floor(dayNumber / 146097);
  const doe = dayNumber - era * 146097;
  const yoe = Math.floor((doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365);
  let year = yoe + era * 400;
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100));
  const mp = Math.floor((5 * doy + 2) / 153);
  const day = doy - Math.floor((153 * mp + 2) / 5) + 1;
  const month = mp + (mp < 10 ? 3 : -9);
  if (month <= 2) year += 1;
  return { year, month, day };
}

function nthWeekdayOfMonth(year, month, weekday, n) {
  const first = new Date(Date.UTC(year, month - 1, 1));
  const firstWeekday = first.getUTCDay();
  return 1 + ((weekday - firstWeekday + 7) % 7) + (n - 1) * 7;
}

// US Eastern DST, which America/Detroit follows.
// Starts 2:00 AM EST (07:00 UTC) on the second Sunday of March.
// Ends 2:00 AM EDT (06:00 UTC) on the first Sunday of November.
function dstBoundsUtc(year) {
  const startDay = nthWeekdayOfMonth(year, 3, 0, 2);
  const endDay = nthWeekdayOfMonth(year, 11, 0, 1);
  return {
    start: Date.UTC(year, 2, startDay, 7, 0, 0) / 1000,
    end: Date.UTC(year, 10, endDay, 6, 0, 0) / 1000,
  };
}

function detroitOffsetSeconds(utcSeconds) {
  const year = new Date(utcSeconds * 1000).getUTCFullYear();
  const { start, end } = dstBoundsUtc(year);
  if (utcSeconds >= start && utcSeconds < end) return -4 * 3600;
  return -5 * 3600;
}

function parseIsoParts(iso) {
  if (typeof iso !== "string" || iso.length < 16) return null;
  const year = Number(iso.slice(0, 4));
  const month = Number(iso.slice(5, 7));
  const day = Number(iso.slice(8, 10));
  const hour = Number(iso.slice(11, 13));
  const minute = Number(iso.slice(14, 16));
  let second = 0;
  if (iso.length >= 19 && iso[16] === ":") second = Number(iso.slice(17, 19));
  if (![year, month, day, hour, minute, second].every(Number.isFinite)) return null;

  let offset = null;
  const zoneIdx = Math.max(iso.indexOf("Z"), iso.indexOf("+", 16), iso.indexOf("-", 16));
  if (iso.includes("Z")) {
    offset = 0;
  } else {
    const plus = iso.indexOf("+", 16);
    const minus = iso.indexOf("-", 16);
    const signPos = plus > 0 ? plus : minus;
    if (signPos > 0) {
      const sign = iso[signPos] === "-" ? -1 : 1;
      const oh = Number(iso.slice(signPos + 1, signPos + 3));
      let om = 0;
      if (iso[signPos + 3] === ":") om = Number(iso.slice(signPos + 4, signPos + 6));
      else if (iso.length >= signPos + 5) om = Number(iso.slice(signPos + 3, signPos + 5));
      if (Number.isFinite(oh) && Number.isFinite(om)) offset = sign * (oh * 3600 + om * 60);
    }
  }
  return { year, month, day, hour, minute, second, offset };
}

// ISO with an offset (USGS) or a Z suffix. Returns Unix seconds, or null.
function parseOffsetIsoToUtc(iso) {
  const parts = parseIsoParts(iso);
  if (!parts || parts.offset === null) return null;
  const local = civilToUnix(parts.year, parts.month, parts.day, parts.hour, parts.minute, parts.second);
  return local - parts.offset;
}

// Open-Meteo local timestamps have no offset. They are America/Detroit wall time.
// During the November overlap, standard time (EST) wins.
function detroitLocalToUtc(iso) {
  const parts = parseIsoParts(iso);
  if (!parts) return null;
  const wall = civilToUnix(parts.year, parts.month, parts.day, parts.hour, parts.minute, parts.second);
  const asEst = wall + 5 * 3600;
  if (detroitOffsetSeconds(asEst) === -5 * 3600) return asEst;
  const asEdt = wall + 4 * 3600;
  if (detroitOffsetSeconds(asEdt) === -4 * 3600) return asEdt;
  return asEst;
}

function wallParts(utcSeconds) {
  const off = detroitOffsetSeconds(utcSeconds);
  const wall = new Date((utcSeconds + off) * 1000);
  return {
    year: wall.getUTCFullYear(),
    month: wall.getUTCMonth() + 1,
    day: wall.getUTCDate(),
    weekday: wall.getUTCDay(),
    hour: wall.getUTCHours(),
    minute: wall.getUTCMinutes(),
  };
}

function format12Hour(hour, minute) {
  const ampm = hour >= 12 ? "PM" : "AM";
  let h = hour % 12;
  if (h === 0) h = 12;
  return `${h}:${String(minute).padStart(2, "0")} ${ampm}`;
}

function formatDetroitClock(utcSeconds) {
  const wall = wallParts(utcSeconds);
  return format12Hour(wall.hour, wall.minute);
}

function formatDetroitDate(utcSeconds) {
  const wall = wallParts(utcSeconds);
  return `${WEEKDAYS[wall.weekday]}, ${MONTHS_SHORT[wall.month - 1]} ${wall.day}`;
}

function formatChartTick(isoOrMs) {
  const utc = typeof isoOrMs === "number" ? isoOrMs : parseOffsetIsoToUtc(isoOrMs);
  if (utc === null) return "";
  const wall = wallParts(utc);
  let h = wall.hour % 12;
  if (h === 0) h = 12;
  const ap = wall.hour >= 12 ? "p" : "a";
  return `${WEEKDAYS_SHORT[wall.weekday]} ${h}${ap}`;
}

module.exports = {
  WEEKDAYS,
  MONTHS_SHORT,
  daysFromCivil,
  civilFromDays,
  civilToUnix,
  nthWeekdayOfMonth,
  dstBoundsUtc,
  detroitOffsetSeconds,
  parseOffsetIsoToUtc,
  detroitLocalToUtc,
  formatDetroitClock,
  formatDetroitDate,
  formatChartTick,
};
