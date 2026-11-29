# RiverClock manual tests

Automated coverage lives in `river-job` (`npm test`, 31 tests) and in the Rooibos package (`roku/out/riverclock-tests.zip`). This file is the device and browser list. Check a box only after you have done that step.

## Phase 1 — values

- [ ] Latest gage height from the fixture or a fresh USGS fetch looks like the [USGS page for 04125460](https://waterdata.usgs.gov/monitoring-location/USGS-04125460/). The saved fixture was **3.93 ft** at **2026-11-28 5:00 PM EST**, station **PINE RIVER AT HIGH SCHOOL BRIDGE NR HOXEYVILLE, MI**, 3-hour change **-0.01 ft** (steady).

## Phase 2 — chart

- [ ] `river-job/out/river.png` is a dark 1100x420 chart, line in light blue, latest point marked, axis label `ft`, weekday-and-hour labels in Detroit time.
- [ ] `river-job/out/river-gap.png` shows a break, not a line connecting across the hole.
- [ ] `river-job/out/river-empty.png` says `No data` and the job did not throw.

## Phase 3 — Pages

- [ ] Repository is public.
- [ ] Settings, Pages, Source is GitHub Actions.
- [ ] Actions, Update River Data, Run workflow (site id `04125460`) finishes green.
- [ ] `curl -I` on `river.json` is HTTP 200 and `content-type` includes `application/json`.
- [ ] `curl -I` on `river.png` is HTTP 200 and `content-type` includes `image/png`.
- [ ] `generatedAt` in `river.json` is within the last 90 minutes.
- [ ] A run with site id `00000000` fails, and the previously published `river.json` is still the good file.

## Phase 4 — device bring-up

- [ ] Developer mode is on (Home x3, Up x2, Right, Left, Right, Left, Right). The installer URL and password are written down, and the password is only in `roku/.env`.
- [ ] `cd roku && npm run deploy` sideloads. The TV launches the app.
- [ ] Telnet to port 8087 while it is the screensaver, or 8085 if it was launched as a channel. Log shows `RiverClock: RunScreenSaver` (or `Main` if you used the fallback). No red errors.
- [ ] The clock changes at the next minute.
- [ ] Settings, Theme, Screensavers lists RiverClock, and it starts after the idle timeout.
- [ ] If it is not in that list, the fallback in the README was applied and the channel still shows the same screen. Note which path you used:

      Screensaver: yes / no

## Phase 5 — data and failure

- [ ] Sideload `roku/out/riverclock-tests.zip`. Rooibos reports the Detroit time, weather-code, parser, and backoff tests passing. Redeploy the real package afterward.
- [ ] With Wi-Fi on, weather and river numbers appear within one refresh, and the chart image loads.
- [ ] Turn Wi-Fi off, or block `api.open-meteo.com` and `dwasilewski3.github.io`. The last numbers remain and `STALE` is visible.
- [ ] Restore the network. Within one refresh cycle the `STALE` marker clears if the new data is fresh.
- [ ] Footer still reads `Weather data by Open-Meteo.com`.

## Phase 6 — the TV

- [ ] Screenshot saved to `docs/screenshots/`.
- [ ] In a dark room, the clock and gage height are readable from a normal seat. The screen is not bright white.
- [ ] A long station name ends in an ellipsis instead of covering the weather.
- [ ] Values such as a negative temperature and a height like `10.52 ft` stay inside their panels.
- [ ] After 5 minutes the layout has shifted a few pixels and nothing is clipped off the TV.

## Phase 7 — soak and recovery

- [ ] Leave it running 24 hours. Every few hours, note `chanperf` (port 8080) or the app's `channel available memory KB` line. Memory should not climb without bound.
- [ ] Reboot the Roku. The screen comes back, uses the cache immediately, then refreshes.
- [ ] Wake from idle. The screensaver starts again.
- [ ] GitHub Pages or USGS outage: Actions fails, the old Pages files remain, the Roku shows the cache and `STALE` once the reading is older than 3 hours.
- [ ] Open-Meteo outage: river still updates, weather shows the cache and `STALE`.
- [ ] Call volume for a normal day is about 48 Open-Meteo calls and 24 USGS calls.
- [ ] `git grep` and `git log -S` show no real password, token, or API key. `roku/.env` is untracked.

## Notes

Write the date, the Roku model, and anything that failed:

```text

```
