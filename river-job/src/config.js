"use strict";

// Single source of truth for the data job. The Roku channel mirrors these
// values in roku/source/config.bs. Change both together.

const SITE_ID = "04125460";
const PARAMETER_CD = "00065";
const LATITUDE = 44.1933;
const LONGITUDE = -85.7698;
const TIME_ZONE = "America/Detroit";

const USER_AGENT = "RiverClock/1.0 (https://github.com/DWasilewski3/RiverClock; hourly gage-height display)";

// USGS asks clients to identify themselves and to avoid rapid polling.
// The GitHub Actions cron is hourly (minute 17). Do not call the live
// endpoint from tests.
const MIN_POLL_INTERVAL_MS = 60 * 60 * 1000;

const STEADY_THRESHOLD_FT = 0.05;
const TREND_WINDOW_MS = 3 * 60 * 60 * 1000;
const TARGET_POINT_COUNT = 100;

// USGS graphs this site with a default gap of 72 minutes.
const GAP_THRESHOLD_MS = 72 * 60 * 1000;

const CHART_WIDTH = 1100;
const CHART_HEIGHT = 420;

function usgsUrl(siteId = SITE_ID) {
  if (!/^\d{8,15}$/.test(siteId)) {
    throw new Error(`Invalid USGS site id: ${siteId}`);
  }
  const params = new URLSearchParams({
    format: "json",
    sites: siteId,
    parameterCd: PARAMETER_CD,
    period: "P7D",
  });
  return `https://waterservices.usgs.gov/nwis/iv/?${params.toString()}`;
}

function openMeteoUrl() {
  const params = new URLSearchParams({
    latitude: String(LATITUDE),
    longitude: String(LONGITUDE),
    current: "temperature_2m,apparent_temperature,weather_code,wind_speed_10m,is_day",
    daily: "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max",
    temperature_unit: "fahrenheit",
    wind_speed_unit: "mph",
    timezone: TIME_ZONE,
    forecast_days: "5",
  });
  return `https://api.open-meteo.com/v1/forecast?${params.toString()}`;
}

module.exports = {
  SITE_ID,
  PARAMETER_CD,
  LATITUDE,
  LONGITUDE,
  TIME_ZONE,
  USER_AGENT,
  MIN_POLL_INTERVAL_MS,
  STEADY_THRESHOLD_FT,
  TREND_WINDOW_MS,
  TARGET_POINT_COUNT,
  GAP_THRESHOLD_MS,
  CHART_WIDTH,
  CHART_HEIGHT,
  usgsUrl,
  openMeteoUrl,
};
