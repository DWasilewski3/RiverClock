"use strict";

// Mirrored by roku/source/freshness.bs. Keep the two in step.

const WEATHER_STALE_SEC = 2 * 60 * 60;
const RIVER_STALE_SEC = 3 * 60 * 60;
const SUCCESS_INTERVAL_SEC = 30 * 60;
const BACKOFF_STEPS_SEC = [60, 120, 240, 480, 1800];

function nextDelaySec(failed, previousDelaySec) {
  if (!failed) return SUCCESS_INTERVAL_SEC;
  if (!previousDelaySec || previousDelaySec >= SUCCESS_INTERVAL_SEC) return BACKOFF_STEPS_SEC[0];
  for (const step of BACKOFF_STEPS_SEC) {
    if (step > previousDelaySec) return step;
  }
  return BACKOFF_STEPS_SEC[BACKOFF_STEPS_SEC.length - 1];
}

function ageIsStale(observedAtMs, nowMs, staleAfterSec) {
  if (!Number.isFinite(observedAtMs) || observedAtMs <= 0) return true;
  return nowMs - observedAtMs > staleAfterSec * 1000;
}

// A failed fetch keeps the previous payload and forces the stale flag.
// A successful fetch replaces it. The caller still checks age separately.
function applyFetch(previous, result, nowMs) {
  if (result && result.ok && result.data) {
    return {
      data: result.data,
      fetchedAtMs: nowMs,
      fetchFailed: false,
      error: null,
    };
  }
  if (previous && previous.data) {
    return {
      data: previous.data,
      fetchedAtMs: previous.fetchedAtMs,
      fetchFailed: true,
      error: (result && result.error) || "Fetch failed",
    };
  }
  return {
    data: null,
    fetchedAtMs: 0,
    fetchFailed: true,
    error: (result && result.error) || "Fetch failed",
  };
}

module.exports = {
  WEATHER_STALE_SEC,
  RIVER_STALE_SEC,
  SUCCESS_INTERVAL_SEC,
  BACKOFF_STEPS_SEC,
  nextDelaySec,
  ageIsStale,
  applyFetch,
};
