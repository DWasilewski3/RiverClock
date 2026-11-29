function rcParseRiver(body) {
  if (body === undefined || body === null || body === "") {
    return { ok: false, error: "Empty body" };
  }
  var parsed = body;
  if (typeof body === "string") {
    try {
      parsed = JSON.parse(body);
    } catch (err) {
      return { ok: false, error: "Malformed JSON" };
    }
  }
  if (!parsed || typeof parsed !== "object") {
    return { ok: false, error: "Malformed JSON" };
  }
  if (!parsed.latest) {
    return { ok: false, error: parsed.error || "River JSON has no latest value" };
  }
  return {
    ok: true,
    error: "",
    data: {
      generatedAt: parsed.generatedAt,
      stationName: parsed.stationName,
      siteId: parsed.siteId,
      latest: parsed.latest,
      trend: parsed.trend,
      trendDeltaFt: parsed.trendDeltaFt
    }
  };
}

function rcCacheBuster(iso) {
  if (!iso) return "0";
  return String(iso).replace(/[-:.TZ+]/g, "");
}

function rcRenderRiver(data, stale) {
  var station = document.getElementById("river-station");
  var height = document.getElementById("river-height");
  var trend = document.getElementById("river-trend");
  var asOf = document.getElementById("river-asof");
  var staleEl = document.getElementById("river-stale");
  var chart = document.getElementById("river-chart");
  if (stale) staleEl.removeAttribute("hidden");
  else staleEl.setAttribute("hidden", "");
  if (!data) {
    station.textContent = "No river data";
    height.textContent = "-- ft";
    trend.textContent = "";
    trend.className = "trend";
    asOf.textContent = "";
    chart.removeAttribute("src");
    chart.classList.add("missing");
    return;
  }
  station.textContent = data.stationName || "River";
  var value = data.latest ? rcFormatNumber(data.latest.value, 2) : "--";
  height.textContent = value + " ft";
  var delta = rcFormatNumber(data.trendDeltaFt, 2);
  trend.className = "trend";
  if (data.trend === "rising") {
    trend.classList.add("rising");
    trend.textContent = "↑ Rising " + delta + " ft";
  } else if (data.trend === "falling") {
    trend.classList.add("falling");
    trend.textContent = "↓ Falling " + delta + " ft";
  } else {
    trend.classList.add("steady");
    trend.textContent = "– Steady " + delta + " ft";
  }
  var when = "";
  if (data.latest && data.latest.time) {
    var utc = rcIsoToUtcMs(data.latest.time);
    if (utc) when = rcFormatDetroitClock(utc);
  }
  asOf.textContent = when ? "as of " + when : "";
  if (data.generatedAt) {
    var next = RC_CONFIG.riverPngUrl + "?t=" + rcCacheBuster(data.generatedAt);
    if (chart.getAttribute("src") !== next) {
      chart.classList.remove("missing");
      chart.onload = function () {
        chart.classList.remove("missing");
      };
      chart.onerror = function () {
        chart.classList.add("missing");
      };
      chart.src = next;
    }
  }
}
