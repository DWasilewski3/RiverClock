"use strict";

const fs = require("fs");
const path = require("path");
const { loadImage } = require("canvas");
const { GAP_THRESHOLD_MS } = require("../src/config");
const { buildRiverJson, parseUsgs } = require("../src/buildRiverJson");
const { renderChart, pngSize, seriesWithGaps, yAxisBounds, MIN_Y_SPAN_FT } = require("../src/renderChart");

const fixtures = path.join(__dirname, "fixtures");
const outDir = path.join(__dirname, "..", "out");

function load(name) {
  return JSON.parse(fs.readFileSync(path.join(fixtures, name), "utf8"));
}

async function nonBackgroundPixels(png) {
  const image = await loadImage(png);
  const { createCanvas } = require("canvas");
  const canvas = createCanvas(image.width, image.height);
  const ctx = canvas.getContext("2d");
  ctx.drawImage(image, 0, 0);
  const pixels = ctx.getImageData(0, 0, image.width, image.height).data;
  let count = 0;
  for (let i = 0; i < pixels.length; i += 4) {
    const r = pixels[i];
    const g = pixels[i + 1];
    const b = pixels[i + 2];
    if (r !== 0x0b || g !== 0x0f || b !== 0x14) count += 1;
  }
  return count;
}

describe("y axis", () => {
  it("does not zoom tighter than half a foot on a quiet series", () => {
    const bounds = yAxisBounds([3.91, 3.93, 3.95]);
    expect(bounds.max - bounds.min).toBeGreaterThan(MIN_Y_SPAN_FT);
    expect(bounds.min).toBeLessThan(3.91);
    expect(bounds.max).toBeGreaterThan(3.95);
  });

  it("still expands when the river actually moves", () => {
    const bounds = yAxisBounds([3, 8]);
    expect(bounds.min).toBeLessThan(3);
    expect(bounds.max).toBeGreaterThan(8);
    expect(bounds.max - bounds.min).toBeCloseTo(6, 5);
  });
});

describe("chart series", () => {
  it("does not invent gaps when downsampling is the only reason points are far apart", () => {
    const parsed = parseUsgs(load("usgs-real.json"));
    const series = seriesWithGaps(parsed.points, GAP_THRESHOLD_MS);
    expect(series.data.some((value) => value === null)).toBe(false);
  });

  it("inserts a gap instead of a line across a multi-hour hole", () => {
    const river = buildRiverJson(load("usgs-gap.json"), { generatedAt: "2026-11-28T18:00:00.000Z" });
    const series = seriesWithGaps(river.points, GAP_THRESHOLD_MS);
    expect(series.data).toContain(null);
    expect(series.data[0]).toBe(3);
    expect(series.data[series.data.length - 1]).toBe(3.52);
  });
});

describe("PNG rendering", () => {
  it("renders the real series at 1100x420 and writes a reviewable file", async () => {
    const payload = load("usgs-real.json");
    const river = buildRiverJson(payload, { generatedAt: "2026-11-28T22:17:00.000Z" });
    const png = await renderChart({ points: parseUsgs(payload).points });
    const size = pngSize(png);
    expect(size).toEqual({ width: 1100, height: 420 });
    expect(png.length).toBeGreaterThan(5 * 1024);
    expect(await nonBackgroundPixels(png)).toBeGreaterThan(1000);
    await fs.promises.mkdir(outDir, { recursive: true });
    await fs.promises.writeFile(path.join(outDir, "river.png"), png);
    await fs.promises.writeFile(path.join(outDir, "river.json"), `${JSON.stringify(river, null, 2)}\n`);
  });

  it("renders a No data image for an empty series", async () => {
    const png = await renderChart({ points: [] });
    expect(pngSize(png)).toEqual({ width: 1100, height: 420 });
    expect(await nonBackgroundPixels(png)).toBeGreaterThan(50);
    await fs.promises.mkdir(outDir, { recursive: true });
    await fs.promises.writeFile(path.join(outDir, "river-empty.png"), png);
  });

  it("writes the gap fixture chart for visual review", async () => {
    const river = buildRiverJson(load("usgs-gap.json"), { generatedAt: "2026-11-28T18:00:00.000Z" });
    const png = await renderChart(river);
    expect(pngSize(png)).toEqual({ width: 1100, height: 420 });
    await fs.promises.mkdir(outDir, { recursive: true });
    await fs.promises.writeFile(path.join(outDir, "river-gap.png"), png);
  });
});
