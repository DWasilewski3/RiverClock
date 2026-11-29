"use strict";

const fs = require("fs");
const path = require("path");
const { WEATHER_CODES, weatherText } = require("../src/weatherCodes");
const {
  civilToUnix,
  civilFromDays,
  daysFromCivil,
  detroitOffsetSeconds,
  parseOffsetIsoToUtc,
  detroitLocalToUtc,
  formatDetroitClock,
  formatDetroitDate,
  formatChartTick,
} = require("../src/detroitTime");
const { nextDelaySec, ageIsStale, applyFetch, WEATHER_STALE_SEC, RIVER_STALE_SEC } = require("../src/freshness");

describe("America/Detroit time", () => {
  it("round-trips civil dates through the day-count algorithm", () => {
    for (let year = 2024; year <= 2028; year += 1) {
      for (let month = 1; month <= 12; month += 1) {
        const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
        for (let day = 1; day <= last; day += 3) {
          const days = daysFromCivil(year, month, day);
          expect(civilFromDays(days)).toEqual({ year, month, day });
          expect(Math.floor(Date.UTC(year, month - 1, day) / 86400000)).toBe(days);
        }
      }
    }
  });

  it("matches Date.UTC for civil timestamps", () => {
    const samples = [
      [2026, 1, 15, 17, 0, 0],
      [2026, 3, 8, 7, 0, 0],
      [2026, 7, 15, 22, 0, 0],
      [2026, 11, 1, 6, 0, 0],
      [2026, 11, 28, 22, 0, 0],
    ];
    for (const [year, month, day, hour, minute, second] of samples) {
      const expected = Math.floor(Date.UTC(year, month - 1, day, hour, minute, second) / 1000);
      expect(civilToUnix(year, month, day, hour, minute, second)).toBe(expected);
    }
  });

  it("matches the Intl Detroit offset across DST changes", () => {
    const stamps = [];
    for (let day = 1; day <= 365; day += 15) {
      stamps.push(Date.UTC(2026, 0, day, 12, 0, 0) / 1000);
    }
    const year = 2026;
    stamps.push(Date.UTC(year, 2, 8, 6, 59, 59) / 1000);
    stamps.push(Date.UTC(year, 2, 8, 7, 0, 0) / 1000);
    stamps.push(Date.UTC(year, 10, 1, 5, 59, 59) / 1000);
    stamps.push(Date.UTC(year, 10, 1, 6, 0, 0) / 1000);

    for (const utc of stamps) {
      const fmt = new Intl.DateTimeFormat("en-US", {
        timeZone: "America/Detroit",
        timeZoneName: "shortOffset",
        hour: "2-digit",
        hourCycle: "h23",
      });
      const name = fmt.formatToParts(new Date(utc * 1000)).find((part) => part.type === "timeZoneName").value;
      const match = name.match(/GMT([+-])(\d+)(?::(\d+))?/);
      expect(match).not.toBeNull();
      const sign = match[1] === "-" ? -1 : 1;
      const expected = sign * (Number(match[2]) * 3600 + Number(match[3] || 0) * 60);
      expect(detroitOffsetSeconds(utc)).toBe(expected);
      const shiftedDays = Math.floor((utc + expected) / 86400);
      const wall = new Date((utc + expected) * 1000);
      expect((shiftedDays + 4) % 7).toBe(wall.getUTCDay());
    }
  });

  it("formats USGS instants in Detroit, including summer when the site stays on EST", () => {
    const january = parseOffsetIsoToUtc("2026-01-15T17:00:00.000-05:00");
    const july = parseOffsetIsoToUtc("2026-07-15T17:00:00.000-05:00");
    expect(formatDetroitClock(january)).toBe("5:00 PM");
    expect(formatDetroitDate(january)).toBe("Thursday, Jan 15");
    expect(formatDetroitClock(july)).toBe("6:00 PM");
    expect(formatChartTick("2026-11-28T17:00:00.000-05:00")).toBe("Sat 5p");
    expect(formatChartTick("2026-07-15T17:00:00.000-05:00")).toBe("Wed 6p");
  });

  it("treats Open-Meteo timestamps as Detroit wall time", () => {
    const utc = detroitLocalToUtc("2026-11-28T17:30");
    expect(formatDetroitClock(utc)).toBe("5:30 PM");
    const summer = detroitLocalToUtc("2026-07-15T17:00");
    expect(formatDetroitClock(summer)).toBe("5:00 PM");
  });

  it("steps across the spring-forward and fall-back instants", () => {
    expect(formatDetroitClock(Date.UTC(2026, 2, 8, 6, 30, 0) / 1000)).toBe("1:30 AM");
    expect(formatDetroitClock(Date.UTC(2026, 2, 8, 7, 30, 0) / 1000)).toBe("3:30 AM");
    expect(formatDetroitClock(Date.UTC(2026, 10, 1, 5, 30, 0) / 1000)).toBe("1:30 AM");
    expect(formatDetroitClock(Date.UTC(2026, 10, 1, 6, 30, 0) / 1000)).toBe("1:30 AM");
  });
});

describe("weather codes", () => {
  it("covers every code in the Open-Meteo table and falls back for unknown codes", () => {
    const documented = [0, 1, 2, 3, 45, 48, 51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 71, 73, 75, 77, 80, 81, 82, 85, 86, 95, 96, 97, 99];
    expect(Object.keys(WEATHER_CODES).map(Number).sort((a, b) => a - b)).toEqual(documented);
    expect(weatherText(0)).toBe("Clear sky");
    expect(weatherText(95)).toBe("Thunderstorm");
    expect(weatherText(97)).toBe("Heavy thunderstorm");
    expect(weatherText(999)).toBe("Unknown");
    expect(weatherText("nope")).toBe("Unknown");
  });

  it("matches the BrightScript weather-code table", () => {
    const source = fs.readFileSync(path.join(__dirname, "..", "..", "roku", "source", "weatherCodes.bs"), "utf8");
    for (const [code, text] of Object.entries(WEATHER_CODES)) {
      expect(source).toContain(`"${code}": "${text}"`);
    }
  });

  it("parses the saved Open-Meteo response", () => {
    const body = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", "openmeteo-real.json"), "utf8"));
    expect(body.timezone).toBe("America/Detroit");
    expect(body.current.temperature_2m).toBe(38.8);
    expect(body.current.apparent_temperature).toBe(33.5);
    expect(weatherText(body.current.weather_code)).toBe("Clear sky");
    expect(body.current.wind_speed_10m).toBe(4.5);
    expect(body.daily.time).toHaveLength(5);
    expect(body.current_units.temperature_2m).toBe("°F");
    expect(body.current_units.wind_speed_10m).toBe("mp/h");
  });
});

describe("refresh and stale rules", () => {
  it("backs off 1, 2, 4, 8, then 30 minutes and resets after success", () => {
    expect(nextDelaySec(false, 60)).toBe(1800);
    expect(nextDelaySec(true, 1800)).toBe(60);
    expect(nextDelaySec(true, 60)).toBe(120);
    expect(nextDelaySec(true, 120)).toBe(240);
    expect(nextDelaySec(true, 240)).toBe(480);
    expect(nextDelaySec(true, 480)).toBe(1800);
    expect(nextDelaySec(true, 1800)).toBe(60);
  });

  it("keeps previous data and flags stale on HTTP 500, empty body, and bad JSON", () => {
    const previous = { data: { temperature: 40 }, fetchedAtMs: 1_000 };
    for (const result of [
      { ok: false, error: "HTTP 500" },
      { ok: false, error: "Empty body" },
      { ok: false, error: "Malformed JSON" },
    ]) {
      const next = applyFetch(previous, result, 5_000);
      expect(next.data).toEqual(previous.data);
      expect(next.fetchFailed).toBe(true);
      expect(next.fetchedAtMs).toBe(1_000);
    }
  });

  it("replaces data on success and marks age against the 2h and 3h windows", () => {
    const next = applyFetch(null, { ok: true, data: { temperature: 41 } }, 10_000);
    expect(next.fetchFailed).toBe(false);
    expect(next.data.temperature).toBe(41);
    expect(ageIsStale(10_000, 10_000 + WEATHER_STALE_SEC * 1000, WEATHER_STALE_SEC)).toBe(false);
    expect(ageIsStale(10_000, 10_000 + WEATHER_STALE_SEC * 1000 + 1, WEATHER_STALE_SEC)).toBe(true);
    expect(ageIsStale(10_000, 10_000 + RIVER_STALE_SEC * 1000 + 1, RIVER_STALE_SEC)).toBe(true);
  });
});
