"use strict";

const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { buildDisplayRiver } = require("../src/buildRiverJson");

const usgsPath = path.join(__dirname, "..", "..", "webos-app", "js", "usgs.js");
const context = { console, Date, Number, String, JSON, isFinite, isNaN };
vm.createContext(context);
vm.runInContext(fs.readFileSync(usgsPath, "utf8"), context);

const fixtures = path.join(__dirname, "fixtures");
const generatedAt = "2026-11-28T22:17:00.000Z";

function load(name) {
  return JSON.parse(fs.readFileSync(path.join(fixtures, name), "utf8"));
}

function display(payload) {
  return context.rcParseUsgsDisplay(payload, generatedAt);
}

describe("on-TV USGS display parser", () => {
  it.each(["usgs-real.json", "usgs-nodata.json", "usgs-empty.json", "usgs-gap.json", "usgs-ice.json"])(
    "matches buildDisplayRiver for %s",
    (name) => {
      const payload = load(name);
      expect(display(payload)).toEqual(buildDisplayRiver(payload, { generatedAt }));
    }
  );

  it("keeps discharge in cfs and converts water temperature to Fahrenheit", () => {
    const payload = {
      value: {
        timeSeries: [
          {
            sourceInfo: {
              siteName: "PINE RIVER AT HIGH SCHOOL BRIDGE NR HOXEYVILLE, MI",
              siteCode: [{ value: "04125460" }],
            },
            variable: {
              variableCode: [{ value: "00065" }],
              unit: { unitCode: "ft" },
              noDataValue: -999999,
            },
            values: [{
              value: [
                { value: "3.90", qualifiers: ["P"], dateTime: "2026-11-28T14:00:00.000-05:00" },
                { value: "4.00", qualifiers: ["P"], dateTime: "2026-11-28T17:00:00.000-05:00" },
              ],
            }],
          },
          {
            sourceInfo: { siteName: "ignored", siteCode: [{ value: "04125460" }] },
            variable: {
              variableCode: [{ value: "00060" }],
              unit: { unitCode: "ft3/s" },
              noDataValue: -999999,
            },
            values: [{
              value: [
                { value: "210", qualifiers: ["P"], dateTime: "2026-11-28T14:00:00.000-05:00" },
                { value: "216", qualifiers: ["P"], dateTime: "2026-11-28T17:00:00.000-05:00" },
              ],
            }],
          },
          {
            sourceInfo: { siteName: "ignored", siteCode: [{ value: "04125460" }] },
            variable: {
              variableCode: [{ value: "00010" }],
              unit: { unitCode: "deg C" },
              noDataValue: -999999,
            },
            values: [{
              value: [
                { value: "5", qualifiers: ["P"], dateTime: "2026-11-28T14:00:00.000-05:00" },
                { value: "6.5", qualifiers: ["P"], dateTime: "2026-11-28T17:00:00.000-05:00" },
              ],
            }],
          },
        ],
      },
    };
    const river = display(payload);
    expect(river).toEqual(buildDisplayRiver(payload, { generatedAt }));
    expect(river.trend).toBe("rising");
    expect(river.trendDeltaFt).toBe(0.1);
    expect(river.discharge.map((point) => point.v)).toEqual([210, 216]);
    expect(river.waterTemperature.map((point) => point.v)).toEqual([41, 43.7]);
  });

  it("rejects a malformed body", () => {
    const river = display("{");
    expect(river.latest).toBeNull();
    expect(river.error).toBe("Malformed JSON");
  });
});