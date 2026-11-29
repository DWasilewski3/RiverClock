"use strict";

const fs = require("fs");
const path = require("path");

function loadEnv(file) {
  if (!fs.existsSync(file)) return {};
  const env = {};
  for (const line of fs.readFileSync(file, "utf8").split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    env[trimmed.slice(0, eq).trim()] = trimmed.slice(eq + 1).trim();
  }
  return env;
}

async function main() {
  const env = loadEnv(path.join(__dirname, "..", ".env"));
  const host = process.env.ROKU_IP || env.ROKU_IP;
  const password = process.env.ROKU_PASSWORD || env.ROKU_PASSWORD;
  if (!host || !password) {
    console.error("Create roku/.env from roku/.env.example with ROKU_IP and ROKU_PASSWORD.");
    process.exit(1);
  }
  const rokuDeploy = require("roku-deploy");
  const deploy = rokuDeploy.deploy || (rokuDeploy.rokuDeploy && rokuDeploy.rokuDeploy.deploy);
  if (typeof deploy !== "function") {
    console.error("roku-deploy did not export deploy(). Check the installed package.");
    process.exit(1);
  }
  await deploy({
    host,
    password,
    rootDir: path.join(__dirname, "..", "dist"),
    outDir: path.join(__dirname, "..", "out"),
    outFile: "riverclock",
  });
  console.log(`Sideloaded to ${host}`);
}

main().catch((error) => {
  console.error(error.message || error);
  process.exit(1);
});
