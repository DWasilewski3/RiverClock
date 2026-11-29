var rcWeatherState = null;
var rcRiverState = null;
var rcWeatherDelay = RC_CONFIG.refreshSec;
var rcRiverDelay = RC_CONFIG.refreshSec;
var rcWeatherBusy = false;
var rcRiverBusy = false;
var rcClockTimer = null;
var rcRefreshTimer = null;
var rcShiftTimer = null;
var rcShiftIndex = 0;
var rcShifts = [[0, 0], [8, 4], [-6, 8], [4, -8], [-8, -4], [6, -6], [-4, 6], [8, -2]];

function rcFitStage() {
  var stage = document.getElementById("stage");
  var shift = rcShifts[rcShiftIndex];
  var scale = Math.min(window.innerWidth / 1920, window.innerHeight / 1080);
  if (!isFinite(scale) || scale <= 0) scale = 1;
  var ox = (window.innerWidth - 1920 * scale) / 2 + shift[0] * scale;
  var oy = (window.innerHeight - 1080 * scale) / 2 + shift[1] * scale;
  stage.style.transform = "translate(" + ox + "px, " + oy + "px) scale(" + scale + ")";
}

function rcOnShift() {
  rcShiftIndex = (rcShiftIndex + 1) % rcShifts.length;
  rcFitStage();
}

function rcLoadCache(kind) {
  try {
    var raw = localStorage.getItem(RC_CONFIG.cachePrefix + kind);
    if (!raw) return null;
    var saved = JSON.parse(raw);
    var parsed = kind === "weather" ? rcParseWeather(saved.body) : rcParseRiver(saved.body);
    if (!parsed.ok) return null;
    return {
      data: parsed.data,
      fetchedAtMs: saved.fetchedAtMs || 0,
      fetchFailed: false,
      error: null
    };
  } catch (err) {
    return null;
  }
}

function rcStoreCache(kind, body, fetchedAtMs) {
  try {
    localStorage.setItem(RC_CONFIG.cachePrefix + kind, JSON.stringify({
      body: body,
      fetchedAtMs: fetchedAtMs
    }));
  } catch (err) {
    // A full or blocked store still leaves the on-screen values in memory.
  }
}

function rcDataIsStale(state, kind) {
  if (!state || !state.data) return true;
  if (state.fetchFailed) return true;
  var limit = kind === "weather" ? RC_CONFIG.weatherStaleSec : RC_CONFIG.riverStaleSec;
  var observed = 0;
  if (kind === "weather") observed = rcIsoToUtcMs(state.data.observedAt);
  else if (state.data.latest) observed = rcIsoToUtcMs(state.data.latest.time);
  return rcAgeIsStale(observed, Date.now(), limit);
}

function rcRenderClock() {
  var now = Date.now();
  document.getElementById("clock-time").textContent = rcFormatDetroitClock(now);
  document.getElementById("clock-date").textContent = rcFormatDetroitDate(now);
  rcRenderMoon(now);
}

function rcRenderPanels() {
  rcRenderWeather(rcWeatherState && rcWeatherState.data, rcDataIsStale(rcWeatherState, "weather"));
  rcRenderRiver(rcRiverState && rcRiverState.data, rcDataIsStale(rcRiverState, "river"));
  rcUpdateFooter();
  if (typeof rcUpdateWeatherBackground === "function") {
    rcUpdateWeatherBackground(rcWeatherState && rcWeatherState.data);
  }
}

function rcUpdateFooter() {
  var weatherStale = rcDataIsStale(rcWeatherState, "weather");
  var riverStale = rcDataIsStale(rcRiverState, "river");
  var badge = document.getElementById("stale-badge");
  if (weatherStale || riverStale) badge.removeAttribute("hidden");
  else badge.setAttribute("hidden", "");
  var updated = 0;
  if (rcWeatherState && rcWeatherState.fetchedAtMs > updated) updated = rcWeatherState.fetchedAtMs;
  if (rcRiverState && rcRiverState.fetchedAtMs > updated) updated = rcRiverState.fetchedAtMs;
  document.getElementById("updated").textContent = updated > 0
    ? "Updated " + rcFormatDetroitClock(updated)
    : "Updated --";
}

function rcArmClock() {
  var waitMs = (60 - rcDetroitSeconds(Date.now())) * 1000 - (Date.now() % 1000);
  if (waitMs < 250) waitMs += 60000;
  clearTimeout(rcClockTimer);
  rcClockTimer = setTimeout(function () {
    rcRenderClock();
    rcRenderPanels();
    rcArmClock();
  }, waitMs);
}

function rcArmRefresh() {
  clearTimeout(rcRefreshTimer);
  var delay = rcWeatherDelay;
  if (rcRiverDelay < delay) delay = rcRiverDelay;
  if (delay < 15) delay = 15;
  rcRefreshTimer = setTimeout(rcOnRefresh, delay * 1000);
}

function rcOnRefresh() {
  var startedWeather = rcStartWeather();
  var startedRiver = rcStartRiver();
  if (!startedWeather && !startedRiver) {
    clearTimeout(rcRefreshTimer);
    rcRefreshTimer = setTimeout(rcOnRefresh, 15000);
  }
}

function rcFetchText(url, timeoutSec) {
  var seconds = timeoutSec || RC_CONFIG.requestTimeoutSec;
  var controller = typeof AbortController === "function" ? new AbortController() : null;
  var timer = null;
  if (controller) {
    timer = setTimeout(function () {
      controller.abort();
    }, seconds * 1000);
  }
  return fetch(url, {
    cache: "no-store",
    signal: controller ? controller.signal : undefined
  }).then(function (response) {
    if (timer) clearTimeout(timer);
    if (!response.ok) throw new Error("HTTP " + response.status);
    return response.text();
  }, function (err) {
    if (timer) clearTimeout(timer);
    throw err;
  });
}

function rcStartWeather() {
  if (rcWeatherBusy) return false;
  rcWeatherBusy = true;
  rcFetchText(RC_CONFIG.weatherUrl).then(function (body) {
    var parsed = rcParseWeather(body);
    rcFinishWeather(parsed.ok ? { ok: true, data: parsed.data, body: body } : { ok: false, error: parsed.error });
  }, function (err) {
    rcFinishWeather({ ok: false, error: err && err.message ? err.message : "Fetch failed" });
  });
  return true;
}

function rcFinishWeather(result) {
  rcWeatherBusy = false;
  var now = Date.now();
  rcWeatherState = rcApplyFetch(rcWeatherState, result, now);
  var failed = !(rcWeatherState && rcWeatherState.fetchFailed === false);
  rcWeatherDelay = rcNextDelaySec(failed, rcWeatherDelay);
  if (result.ok && result.body) rcStoreCache("weather", result.body, now);
  rcRenderPanels();
  rcArmRefresh();
}

function rcStartRiver() {
  if (rcRiverBusy) return false;
  rcRiverBusy = true;
  rcFetchText(RC_CONFIG.usgsUrl, RC_CONFIG.riverTimeoutSec).then(function (body) {
    var display = rcParseUsgsDisplay(body);
    if (!display.latest) {
      rcFinishRiver({ ok: false, error: display.error || "USGS response has no gage height" });
      return;
    }
    rcFinishRiver({ ok: true, data: display, body: JSON.stringify(display) });
  }, function (err) {
    rcFinishRiver({ ok: false, error: err && err.message ? err.message : "Fetch failed" });
  });
  return true;
}

function rcLoadBundledRiver() {
  rcFetchText(RC_CONFIG.fallbackRiverUrl).then(function (body) {
    if (rcRiverState && rcRiverState.data && rcRiverState.fetchedAtMs) return;
    var parsed = rcParseRiver(body);
    if (!parsed.ok) return;
    var failed = rcRiverState && rcRiverState.fetchFailed === true;
    rcRiverState = {
      data: parsed.data,
      fetchedAtMs: 0,
      fetchFailed: !!failed,
      error: failed ? rcRiverState.error : null
    };
    rcRenderPanels();
  }, function () {
    // USGS is the live source. A missing bundled file leaves the last cache.
  });
}

function rcFinishRiver(result) {
  rcRiverBusy = false;
  var now = Date.now();
  rcRiverState = rcApplyFetch(rcRiverState, result, now);
  var failed = !(rcRiverState && rcRiverState.fetchFailed === false);
  rcRiverDelay = rcNextDelaySec(failed, rcRiverDelay);
  if (result.ok && result.body) rcStoreCache("river", result.body, now);
  rcRenderPanels();
  rcArmRefresh();
}

function rcPresentFullscreen() {
  if (location.search.indexOf("present=1") === -1) return;
  document.documentElement.classList.add("present");
  var button = document.createElement("button");
  button.id = "present-fullscreen";
  button.type = "button";
  button.textContent = "Full screen";
  button.addEventListener("click", function () {
    var root = document.documentElement;
    var req = root.requestFullscreen || root.webkitRequestFullscreen;
    if (!req) return;
    var pending = req.call(root);
    if (pending && typeof pending.then === "function") {
      pending.then(function () { button.remove(); }, function () {});
    } else {
      button.remove();
    }
  });
  document.body.appendChild(button);
}

function rcBoot() {
  rcBlockScreenSaver();
  rcPresentFullscreen();
  rcWeatherState = rcLoadCache("weather");
  rcRiverState = rcLoadCache("river");
  rcFitStage();
  window.addEventListener("resize", rcFitStage);
  rcRenderClock();
  rcRenderPanels();
  rcArmClock();
  rcShiftTimer = setInterval(rcOnShift, 5 * 60 * 1000);
  if (!rcRiverState) rcLoadBundledRiver();
  rcStartWeather();
  rcStartRiver();
}

document.addEventListener("DOMContentLoaded", rcBoot);
