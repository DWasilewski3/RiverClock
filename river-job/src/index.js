"use strict";

const fs = require("fs");
const path = require("path");
const { SITE_ID } = require("./config");
const { fetchUsgs } = require("./fetchUsgs");
const { buildRiverJson, assertPublishable, parseUsgs } = require("./buildRiverJson");
const { renderChart } = require("./renderChart");

function pagesIndexHtml() {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>RiverClock data</title>
  <meta name="robots" content="noindex">
  <style>
    body { background: #0b0f14; color: #cfd8dc; font-family: sans-serif; margin: 2rem; }
    a { color: #4fc3f7; }
    img { max-width: 100%; height: auto; background: #0b0f14; }
  </style>
</head>
<body>
  <h1>RiverClock</h1>
  <p>A gage-height snapshot from the last time this job ran. The TV apps do not read this page. They request USGS directly. This page does not use cookies or tracking.</p>
  <p><a href="river.json">river.json</a></p>
  <img src="river.png" alt="Seven day gage height" width="1100" height="420">
</body>
</html>
`;
}

function readArg(name) {
  const index = process.argv.indexOf(name);
  if (index === -1) return null;
  return process.argv[index + 1] || null;
}

async function loadPayload() {
  const fixture = readArg("--fixture");
  if (fixture) {
    const text = await fs.promises.readFile(fixture, "utf8");
    return JSON.parse(text);
  }
  const siteId = process.env.USGS_SITE_ID || SITE_ID;
  return fetchUsgs(siteId);
}

async function main() {
  const outDir = process.env.OUTPUT_DIR || path.join(__dirname, "..", "out");
  const payload = await loadPayload();
  const generatedAt = new Date().toISOString();
  const parsed = parseUsgs(payload);
  const river = buildRiverJson(payload, { generatedAt });
  assertPublishable(river);

  await fs.promises.mkdir(outDir, { recursive: true });
  const jsonPath = path.join(outDir, "river.json");
  const pngPath = path.join(outDir, "river.png");
  const htmlPath = path.join(outDir, "index.html");
  // Draw the PNG from the full series. Downsampled JSON points are often more
  // than 72 minutes apart, and those gaps are not missing observations.
  const png = await renderChart({ points: parsed.points });
  await fs.promises.writeFile(jsonPath, `${JSON.stringify(river, null, 2)}\n`);
  await fs.promises.writeFile(pngPath, png);
  await fs.promises.writeFile(htmlPath, pagesIndexHtml());

  console.log(`Station: ${river.stationName}`);
  console.log(`Site: ${river.siteId}`);
  console.log(`Latest: ${river.latest.value} ${river.latest.unit} at ${river.latest.time} (${river.latest.qualifier || "no qualifier"})`);
  console.log(`Trend: ${river.trend} (${river.trendDeltaFt} ft over 3h)`);
  console.log(`Points: ${river.points.length}`);
  console.log(`Wrote ${jsonPath}`);
  console.log(`Wrote ${pngPath}`);
}

if (require.main === module) {
  main().catch((error) => {
    console.error(error.message || error);
    process.exit(1);
  });
}

module.exports = { pagesIndexHtml, main };
