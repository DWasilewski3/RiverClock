"use strict";

const { USER_AGENT, usgsUrl } = require("./config");

const FETCH_TIMEOUT_MS = 90 * 1000;

async function fetchUsgs(siteId, { fetchImpl = globalThis.fetch, timeoutMs = FETCH_TIMEOUT_MS } = {}) {
  const url = usgsUrl(siteId);
  const response = await fetchImpl(url, {
    headers: {
      Accept: "application/json",
      "User-Agent": USER_AGENT,
    },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok) {
    const error = new Error(`USGS request failed: HTTP ${response.status}`);
    error.status = response.status;
    throw error;
  }
  return response.json();
}

module.exports = {
  FETCH_TIMEOUT_MS,
  fetchUsgs,
};
