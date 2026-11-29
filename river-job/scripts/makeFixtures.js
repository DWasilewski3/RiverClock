"use strict";

const fs = require("fs");
const path = require("path");

const outDir = path.join(__dirname, "..", "test", "fixtures");

function wrap(values) {
  return {
    value: {
      timeSeries: [
        {
          sourceInfo: {
            siteName: "PINE RIVER AT HIGH SCHOOL BRIDGE NR HOXEYVILLE, MI",
            siteCode: [{ value: "04125460", network: "NWIS", agencyCode: "USGS" }],
            timeZoneInfo: {
              defaultTimeZone: { zoneOffset: "-05:00", zoneAbbreviation: "EST" },
              daylightSavingsTimeZone: { zoneOffset: "-04:00", zoneAbbreviation: "EDT" },
              siteUsesDaylightSavingsTime: false,
            },
          },
          variable: {
            variableName: "Gage height, ft",
            variableCode: [{ value: "00065", network: "NWIS" }],
            unit: { unitCode: "ft" },
            noDataValue: -999999,
          },
          values: [
            {
              value: values,
              qualifier: [
                { qualifierCode: "P", qualifierDescription: "Provisional data subject to revision." },
                { qualifierCode: "Ice", qualifierDescription: "Ice affected" },
              ],
            },
          ],
        },
      ],
    },
  };
}

function point(dateTime, value, qualifiers = ["P"]) {
  return { value: String(value), qualifiers, dateTime };
}

const fixtures = {
  "usgs-empty.json": wrap([]),
  "usgs-nodata.json": wrap([
    point("2026-11-28T10:00:00.000-05:00", "4.10"),
    point("2026-11-28T10:15:00.000-05:00", "-999999"),
    point("2026-11-28T10:30:00.000-05:00", "4.20"),
    point("2026-11-28T10:45:00.000-05:00", "-999999"),
  ]),
  "usgs-ice.json": wrap([
    point("2026-11-28T12:00:00.000-05:00", "3.40", ["Ice"]),
    point("2026-11-28T15:00:00.000-05:00", "3.55", ["Ice", "P"]),
    point("2026-11-28T18:00:00.000-05:00", "3.70", ["P"]),
  ]),
  "usgs-gap.json": wrap([
    point("2026-11-28T08:00:00.000-05:00", "3.00"),
    point("2026-11-28T08:15:00.000-05:00", "3.02"),
    point("2026-11-28T12:00:00.000-05:00", "3.50"),
    point("2026-11-28T12:15:00.000-05:00", "3.52"),
  ]),
  "usgs-rising.json": wrap([
    point("2026-11-28T14:00:00.000-05:00", "3.00"),
    point("2026-11-28T15:30:00.000-05:00", "3.10"),
    point("2026-11-28T17:00:00.000-05:00", "3.20"),
  ]),
  "usgs-falling.json": wrap([
    point("2026-11-28T14:00:00.000-05:00", "3.50"),
    point("2026-11-28T15:30:00.000-05:00", "3.35"),
    point("2026-11-28T17:00:00.000-05:00", "3.20"),
  ]),
  "usgs-steady.json": wrap([
    point("2026-11-28T14:00:00.000-05:00", "3.10"),
    point("2026-11-28T15:30:00.000-05:00", "3.11"),
    point("2026-11-28T17:00:00.000-05:00", "3.12"),
  ]),
};

for (const [name, body] of Object.entries(fixtures)) {
  fs.writeFileSync(path.join(outDir, name), `${JSON.stringify(body, null, 2)}\n`);
}
console.log(`Wrote ${Object.keys(fixtures).length} fixtures`);
