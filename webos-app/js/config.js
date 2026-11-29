// Mirrors river-job/src/config.js and the archived roku/source/config.bs.
// Change the site, coordinates, and Pages URLs in all three places together.

var RC_CONFIG = {
  siteId: "04125460",
  latitude: 44.1933,
  longitude: -85.7698,
  timeZone: "America/Detroit",
  pagesBase: "https://dwasilewski3.github.io/RiverClock",
  riverJsonUrl: "https://dwasilewski3.github.io/RiverClock/river.json",
  riverPngUrl: "https://dwasilewski3.github.io/RiverClock/river.png",
  weatherUrl: "https://api.open-meteo.com/v1/forecast?latitude=44.1933&longitude=-85.7698&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m,is_day&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&temperature_unit=fahrenheit&wind_speed_unit=mph&timezone=America%2FDetroit&forecast_days=5",
  refreshSec: 1800,
  weatherStaleSec: 7200,
  riverStaleSec: 10800,
  requestTimeoutSec: 15,
  steadyThreshold: 0.05,
  cachePrefix: "riverclock."
};

function rcFormatNumber(value, digits) {
  if (value === undefined || value === null || value === "") return "--";
  var n = Number(value);
  if (!isFinite(n)) return "--";
  var sign = n < 0 ? "-" : "";
  var abs = Math.abs(n);
  var scale = Math.pow(10, digits);
  var scaled = Math.round(abs * scale);
  var whole = Math.floor(scaled / scale);
  if (digits === 0) return sign + String(whole);
  var frac = String(scaled % scale);
  while (frac.length < digits) frac = "0" + frac;
  return sign + String(whole) + "." + frac;
}
