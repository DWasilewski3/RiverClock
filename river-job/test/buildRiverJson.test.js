"use strict";

const fs = require("fs");
const path = require("path");
const { STEADY_THRESHOLD_FT } = require("../src/config");
const { buildRiverJson, computeTrend, downsample, parseUsgs, assertPublishable } = require("../src/buildRiverJson");

const fixtures = path.join(__dirname, "fixtures");

function load(name) {
  return JSON.parse(fs.readFileSync(path.join(fixtures, name), "utf8"));
}

describe("trend fixtures", () => {
  it("classifies rising, falling, and steady", () => {
    expect(STEADY_THRESHOLD_FT).toBe(0.05);
    const rising = computeTrend(parseUsgs(load("usgs-rising.json")).points);
    const falling = computeTrend(parseUsgs(load("usgs-falling.json")).points);
    const steady = computeTrend(parseUsgs(load("usgs-steady.json")).points);
    expect(rising).toMatchObject({ trend: "rising", trendDeltaFt: 0.2 });
    expect(falling).toMatchObject({ trend: "falling", trendDeltaFt: -0.3 });
    expect(steady).toMatchObject({ trend: "steady", trendDeltaFt: 0.02 });
  });
});

describe("downsampling", () => {
  it("keeps the first, last, minimum, and maximum points", () => {
    const points = [];
    for (let i = 0; i < 200; i += 1) {
      const hour = String(Math.floor(i / 60)).padStart(2, "0");
      const minute = String(i % 60).padStart(2, "0");
      points.push({ t: `2026-11-28T${hour}:${minute}:00.000-05:00`, v: 10 });
    }
    points[40].v = -5;
    points[150].v = 80;

    const sampled = downsample(points, 20);
    expect(sampled.length).toBeLessThan(points.length);
    expect(sampled[0]).toEqual(points[0]);
    expect(sampled[sampled.length - 1]).toEqual(points[points.length - 1]);
    expect(sampled.some((point) => point.t === points[40].t && point.v === -5)).toBe(true);
    expect(sampled.some((point) => point.t === points[150].t && point.v === 80)).toBe(true);
    for (let i = 1; i < sampled.length; i += 1) {
      expect(Date.parse(sampled[i].t)).toBeGreaterThan(Date.parse(sampled[i - 1].t));
    }
  });
});

describe("river.json", () => {
  it("builds the published shape from the real fixture", () => {
    const river = buildRiverJson(load("usgs-real.json"), { generatedAt: "2026-11-28T22:17:00.000Z" });
    expect(river.generatedAt).toBe("2026-11-28T22:17:00.000Z");
    expect(river.stationName).toBe("PINE RIVER AT HIGH SCHOOL BRIDGE NR HOXEYVILLE, MI");
    expect(river.siteId).toBe("04125460");
    expect(river.latest).toMatchObject({ value: 3.93, unit: "ft", qualifier: "P" });
    expect(river.trend).toBe("steady");
    expect(river.points.length).toBeGreaterThan(10);
    expect(river.points.length).toBeLessThanOrEqual(102);
    expect(river.points[0].t).toBe("2026-11-21T17:30:00.000-05:00");
    expect(river.points[river.points.length - 1]).toEqual({ t: "2026-11-28T17:00:00.000-05:00", v: 3.93 });
    expect(Math.min(...river.points.map((point) => point.v))).toBe(3.91);
    expect(Math.max(...river.points.map((point) => point.v))).toBe(3.95);
    expect(() => assertPublishable(river)).not.toThrow();
  });

  it("refuses to publish an empty series", () => {
    const river = buildRiverJson(load("usgs-empty.json"));
    expect(() => assertPublishable(river)).toThrow(/empty/i);
  });
});
