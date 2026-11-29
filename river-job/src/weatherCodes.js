"use strict";

// WMO Weather interpretation codes (WW), copied from the Open-Meteo docs:
// https://open-meteo.com/en/docs
// Codes 96 and 99 are only reported by models with an explicit hail forecast.
// Code 97 is "Heavy thunderstorm" in the same table.

const WEATHER_CODES = {
  0: "Clear sky",
  1: "Mainly clear",
  2: "Partly cloudy",
  3: "Overcast",
  45: "Fog",
  48: "Depositing rime fog",
  51: "Light drizzle",
  53: "Moderate drizzle",
  55: "Dense drizzle",
  56: "Light freezing drizzle",
  57: "Dense freezing drizzle",
  61: "Slight rain",
  63: "Moderate rain",
  65: "Heavy rain",
  66: "Light freezing rain",
  67: "Heavy freezing rain",
  71: "Slight snowfall",
  73: "Moderate snowfall",
  75: "Heavy snowfall",
  77: "Snow grains",
  80: "Slight rain showers",
  81: "Moderate rain showers",
  82: "Violent rain showers",
  85: "Slight snow showers",
  86: "Heavy snow showers",
  95: "Thunderstorm",
  96: "Thunderstorm with slight hail",
  97: "Heavy thunderstorm",
  99: "Thunderstorm with heavy hail",
};

function weatherText(code) {
  if (Object.prototype.hasOwnProperty.call(WEATHER_CODES, code)) return WEATHER_CODES[code];
  const numeric = Number(code);
  if (Object.prototype.hasOwnProperty.call(WEATHER_CODES, numeric)) return WEATHER_CODES[numeric];
  return "Unknown";
}

module.exports = {
  WEATHER_CODES,
  weatherText,
};
