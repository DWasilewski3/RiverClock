// Site and coordinates match river-job/src/config.js and roku/source/config.bs.
// The TV reads USGS itself. data/river.json is only the offline fallback.

var RC_CONFIG = {
  siteId: "04125460",
  latitude: 44.19334,
  longitude: -85.769786,
  timeZone: "America/Detroit",
  usgsUrl: "https://waterservices.usgs.gov/nwis/iv/?format=json&sites=04125460&parameterCd=00065,00060,00010&period=P7D",
  fallbackRiverUrl: "data/river.json",
  weatherUrl: "https://api.open-meteo.com/v1/forecast?latitude=44.19334&longitude=-85.769786&timezone=America%2FDetroit&current=temperature_2m%2Capparent_temperature%2Cweather_code%2Cwind_speed_10m%2Cis_day%2Cuv_index&hourly=temperature_2m%2Cwind_speed_10m%2Crain%2Cshowers%2Csnowfall%2Cprecipitation%2Cweather_code&daily=weather_code%2Ctemperature_2m_max%2Ctemperature_2m_min%2Cprecipitation_probability_max%2Csunrise%2Csunset&temperature_unit=fahrenheit&wind_speed_unit=mph&precipitation_unit=inch&forecast_days=5&forecast_hours=24",
  refreshSec: 1800,
  weatherStaleSec: 7200,
  riverStaleSec: 10800,
  requestTimeoutSec: 15,
  riverTimeoutSec: 30,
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
