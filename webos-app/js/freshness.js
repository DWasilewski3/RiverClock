// Mirrored from river-job/src/freshness.js and roku/source/freshness.bs.

var RC_SUCCESS_INTERVAL_SEC = 30 * 60;
var RC_BACKOFF_STEPS_SEC = [60, 120, 240, 480, 1800];

function rcNextDelaySec(failed, previousDelaySec) {
  if (!failed) return RC_SUCCESS_INTERVAL_SEC;
  if (!previousDelaySec || previousDelaySec >= RC_SUCCESS_INTERVAL_SEC) return RC_BACKOFF_STEPS_SEC[0];
  for (var i = 0; i < RC_BACKOFF_STEPS_SEC.length; i += 1) {
    if (RC_BACKOFF_STEPS_SEC[i] > previousDelaySec) return RC_BACKOFF_STEPS_SEC[i];
  }
  return RC_BACKOFF_STEPS_SEC[RC_BACKOFF_STEPS_SEC.length - 1];
}

function rcAgeIsStale(observedAtMs, nowMs, staleAfterSec) {
  if (!isFinite(observedAtMs) || observedAtMs <= 0) return true;
  return nowMs - observedAtMs > staleAfterSec * 1000;
}

// A failed fetch keeps the previous payload and forces the stale flag.
function rcApplyFetch(previous, result, nowMs) {
  if (result && result.ok && result.data) {
    return {
      data: result.data,
      fetchedAtMs: nowMs,
      fetchFailed: false,
      error: null
    };
  }
  if (previous && previous.data) {
    return {
      data: previous.data,
      fetchedAtMs: previous.fetchedAtMs,
      fetchFailed: true,
      error: (result && result.error) || "Fetch failed"
    };
  }
  return {
    data: null,
    fetchedAtMs: 0,
    fetchFailed: true,
    error: (result && result.error) || "Fetch failed"
  };
}
