"use strict";

const { ChartJSNodeCanvas } = require("chartjs-node-canvas");
const { createCanvas } = require("canvas");
const { CHART_WIDTH, CHART_HEIGHT, GAP_THRESHOLD_MS } = require("./config");
const { formatChartTick } = require("./detroitTime");

const BACKGROUND = "#0b0f14";
const LINE = "#4fc3f7";
const LABEL = "#cfd8dc";
const GRID = "rgba(207, 216, 220, 0.16)";

// A quiet river can move only a few hundredths of a foot. Stretching that to
// the full chart makes sensor noise look like a flood. Keep auto-scale, but
// do not zoom tighter than half a foot, then pad 10 percent.
const MIN_Y_SPAN_FT = 0.5;

function yAxisBounds(values) {
  const nums = values.filter((value) => Number.isFinite(value));
  if (nums.length === 0) return { min: 0, max: 1 };
  let min = Math.min(...nums);
  let max = Math.max(...nums);
  if (max - min < MIN_Y_SPAN_FT) {
    const mid = (min + max) / 2;
    min = mid - MIN_Y_SPAN_FT / 2;
    max = mid + MIN_Y_SPAN_FT / 2;
  }
  const pad = (max - min) * 0.1;
  return { min: min - pad, max: max + pad };
}

let renderer;

function chartRenderer() {
  if (!renderer) {
    renderer = new ChartJSNodeCanvas({
      width: CHART_WIDTH,
      height: CHART_HEIGHT,
      backgroundColour: BACKGROUND,
    });
  }
  return renderer;
}

function seriesWithGaps(points, gapMs = GAP_THRESHOLD_MS) {
  const labels = [];
  const data = [];
  for (let i = 0; i < points.length; i += 1) {
    if (i > 0) {
      const delta = Date.parse(points[i].t) - Date.parse(points[i - 1].t);
      if (Number.isFinite(delta) && delta > gapMs) {
        labels.push("");
        data.push(null);
      }
    }
    labels.push(points[i].t);
    data.push(points[i].v);
  }
  return { labels, data };
}

function chartConfig(points) {
  const series = seriesWithGaps(points);
  const yBounds = yAxisBounds(series.data);
  const lastIndex = series.data.length - 1;
  return {
    type: "line",
    data: {
      labels: series.labels,
      datasets: [
        {
          data: series.data,
          spanGaps: false,
          borderColor: LINE,
          backgroundColor: "rgba(79, 195, 247, 0.18)",
          fill: true,
          borderWidth: 3,
          tension: 0,
          pointRadius: series.data.map((_, index) => (index === lastIndex ? 7 : 0)),
          pointBackgroundColor: LINE,
          pointBorderColor: "#e0e0e0",
          pointBorderWidth: series.data.map((_, index) => (index === lastIndex ? 2 : 0)),
        },
      ],
    },
    options: {
      animation: false,
      responsive: false,
      plugins: {
        legend: { display: false },
        tooltip: { enabled: false },
      },
      layout: { padding: { top: 20, right: 28, bottom: 8, left: 8 } },
      scales: {
        x: {
          ticks: {
            color: LABEL,
            font: { size: 22 },
            maxRotation: 0,
            autoSkip: true,
            maxTicksLimit: 7,
            callback(value) {
              const label = this.getLabelForValue(value);
              if (!label) return "";
              return formatChartTick(label);
            },
          },
          grid: { color: GRID },
          border: { color: GRID },
        },
        y: {
          title: {
            display: true,
            text: "ft",
            color: LABEL,
            font: { size: 22 },
          },
          min: yBounds.min,
          max: yBounds.max,
          ticks: {
            color: LABEL,
            font: { size: 22 },
            maxTicksLimit: 6,
          },
          grid: { color: GRID },
          border: { color: GRID },
        },
      },
    },
  };
}

function renderNoData() {
  const canvas = createCanvas(CHART_WIDTH, CHART_HEIGHT);
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = BACKGROUND;
  ctx.fillRect(0, 0, CHART_WIDTH, CHART_HEIGHT);
  ctx.fillStyle = LABEL;
  ctx.font = "32px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("No data", CHART_WIDTH / 2, CHART_HEIGHT / 2);
  return canvas.toBuffer("image/png");
}

async function renderChart(river) {
  const points = river && Array.isArray(river.points) ? river.points : [];
  if (points.length === 0) return renderNoData();
  return chartRenderer().renderToBuffer(chartConfig(points));
}

function pngSize(buffer) {
  const png = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer);
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  if (png.length < 24 || !png.subarray(0, 8).equals(signature)) {
    throw new Error("Not a PNG");
  }
  return { width: png.readUInt32BE(16), height: png.readUInt32BE(20) };
}

module.exports = {
  BACKGROUND,
  MIN_Y_SPAN_FT,
  yAxisBounds,
  seriesWithGaps,
  chartConfig,
  renderChart,
  pngSize,
};
