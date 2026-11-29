"use strict";

const fs = require("fs");
const path = require("path");
const { USER_AGENT, MIN_POLL_INTERVAL_MS } = require("../src/config");
const { fetchUsgs } = require("../src/fetchUsgs");
const { parseUsgs, computeTrend, buildRiverJson } = require("../src/buildRiverJson");

const fixtures = path.join(__dirname, "fixtures");

function load(name) {
  return JSON.parse(fs.readFileSync(path.join(fixtures, name), "utf8"));
}

describe("USGS parser", () => {
  const real = load("usgs-real.json");

  it("returns the latest gage height, timestamp, and 3-hour trend from the real fixture", () => {
    const parsed = parseUsgs(real);
    expect(parsed.ok).toBe(true);
    expect(parsed.stationName).toBe("PINE RIVER AT HIGH SCHOOL BRIDGE NR HOXEYVILLE, MI");
    expect(parsed.siteId).toBe("04125460");
    const latest = parsed.points[parsed.points.length - 1];
    expect(latest.v).toBe(3.93);
    expect(latest.t).toBe("2026-11-28T17:00:00.000-05:00");
    expect(latest.qualifier).toBe("P");

    const trend = computeTrend(parsed.points);
    expect(trend.referenceTime).toBe("2026-11-28T14:00:00.000-05:00");
    expect(trend.referenceValue).toBe(3.94);
    expect(trend.trendDeltaFt).toBe(-0.01);
    expect(trend.trend).toBe("steady");

    console.log(`Station: ${parsed.stationName}`);
    console.log(`Latest gage height: ${latest.v} ft at ${latest.t}`);
    console.log(`3-hour trend: ${trend.trend} (${trend.trendDeltaFt} ft from ${trend.referenceValue} ft)`);
  });

  it("drops noData sentinels instead of charting -999999", () => {
    const parsed = parseUsgs(load("usgs-nodata.json"));
    expect(parsed.ok).toBe(true);
    expect(parsed.points.map((point) => point.v)).toEqual([4.1, 4.2]);
    expect(parsed.points.some((point) => point.v <= -999999)).toBe(false);
    const river = buildRiverJson(load("usgs-nodata.json"), { generatedAt: "2026-11-28T16:00:00.000Z" });
    expect(river.latest.value).toBe(4.2);
    expect(river.points.some((point) => point.v <= -999999)).toBe(false);
  });

  it("returns a clear error for an empty series", () => {
    const parsed = parseUsgs(load("usgs-empty.json"));
    expect(parsed.ok).toBe(false);
    expect(parsed.error).toMatch(/empty/i);
    expect(parsed.points).toEqual([]);
    const river = buildRiverJson(load("usgs-empty.json"), { generatedAt: "2026-11-28T16:00:00.000Z" });
    expect(river.latest).toBeNull();
    expect(river.error).toMatch(/empty/i);
  });

  it("keeps ice and provisional values and records the qualifier", () => {
    const parsed = parseUsgs(load("usgs-ice.json"));
    expect(parsed.points).toHaveLength(3);
    expect(parsed.points[0].qualifier).toBe("Ice");
    expect(parsed.points[1].qualifier).toBe("Ice,P");
    expect(parsed.points[2].v).toBe(3.7);
  });

  it("computes trend across a multi-hour gap without throwing", () => {
    const parsed = parseUsgs(load("usgs-gap.json"));
    const trend = computeTrend(parsed.points);
    expect(trend.referenceTime).toBe("2026-11-28T08:15:00.000-05:00");
    expect(trend.trendDeltaFt).toBe(0.5);
    expect(trend.trend).toBe("rising");
  });
});

describe("USGS etiquette", () => {
  it("sends a descriptive User-Agent and no credential header", async () => {
    let seen;
    const fetchImpl = async (url, options) => {
      seen = { url, options };
      return {
        ok: true,
        status: 200,
        json: async () => ({ value: { timeSeries: [] } }),
      };
    };
    await fetchUsgs("04125460", { fetchImpl });
    expect(seen.options.headers["User-Agent"]).toBe(USER_AGENT);
    expect(seen.options.headers["User-Agent"]).toMatch(/RiverClock/);
    expect(seen.options.headers["User-Agent"].toLowerCase()).not.toMatch(/api[_-]?key|bearer|secret|token/);
    expect(seen.url).toContain("sites=04125460");
    expect(seen.url).toContain("parameterCd=00065");
    expect(seen.options.headers.Authorization).toBeUndefined();
  });

  it("caps polling at one request per hour", () => {
    expect(MIN_POLL_INTERVAL_MS).toBeGreaterThanOrEqual(60 * 60 * 1000);
  });
});
