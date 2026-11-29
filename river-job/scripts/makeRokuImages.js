"use strict";

const fs = require("fs");
const path = require("path");
const { createCanvas } = require("canvas");

const outDir = path.join(__dirname, "..", "..", "roku", "images");

function paint(width, height, file, title, titleSize) {
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#0b0f14";
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = "#4fc3f7";
  ctx.lineWidth = Math.max(4, Math.round(height / 70));
  ctx.beginPath();
  ctx.moveTo(width * 0.12, height * 0.62);
  ctx.lineTo(width * 0.32, height * 0.4);
  ctx.lineTo(width * 0.5, height * 0.52);
  ctx.lineTo(width * 0.88, height * 0.28);
  ctx.stroke();
  ctx.fillStyle = "#cfd8dc";
  ctx.font = `${titleSize}px sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(title, width / 2, height * 0.8);
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, file), canvas.toBuffer("image/png"));
}

paint(540, 405, "icon_fhd.png", "RiverClock", 42);
paint(1920, 1080, "splash_fhd.png", "RiverClock", 72);
console.log("Wrote roku/images/icon_fhd.png and splash_fhd.png");
