# RiverClock

A dark, large-type sleep screen for an LG webOS TV. It shows a 12-hour clock in `America/Detroit`, the current Open-Meteo forecast, and the USGS gage height for the Pine River at High School Bridge near Hoxeyville, Michigan, with a 7-day chart.

The target set is an LG 55QNED80UQA (2022 QNED, webOS 22). The app is a normal webOS web app, so other webOS 22 sets can run the same package.

Nothing here uses an API key, a paid host, or analytics. The TV talks to Open-Meteo directly. A free GitHub Actions job fetches USGS once an hour and publishes `river.json` and `river.png` to GitHub Pages.

LG does not let a sideloaded app replace the system screensaver. You open RiverClock from the home screen. Once it is in front, it stays up and answers the TV's screensaver request with "no", using the same Luna `tvpower` call other webOS apps use to stay visible. It does not disable the TV's own auto-off timer. Turn that off in Settings if the panel should stay on overnight.

## What you will see

- Clock and date, top left. The clock updates on the minute boundary.
- Weather, top right: temperature, feels-like, conditions, wind, and five days of high, low, and precipitation chance.
- River, along the bottom: station name, gage height in feet, a rising / falling / steady marker, the observation time, and the chart.
- Footer: `Weather data by Open-Meteo.com` and `Updated HH:MM`.
- `STALE` in amber when a fetch fails, when weather is older than 2 hours, or when the gage reading is older than 3 hours.
- The whole layout shifts a few pixels every 5 minutes.

Steady means the gage moved less than 0.05 ft over the previous 3 hours.

## How the pieces fit

```text
USGS waterservices  --hourly-->  GitHub Actions  -->  GitHub Pages
                                                          |  river.json
                                                          |  river.png
Open-Meteo  --every 30 min-->  LG webOS app     <--------+
```

USGS site `04125460` is **Pine River at High School Bridge NR Hoxeyville, MI**, parameter `00065` (gage height, feet). It is not the Manistee River near Mesick. Weather uses the gage coordinates, latitude 44.1933 and longitude -85.7698.

The gage's own timestamps stay on EST all year (`siteUsesDaylightSavingsTime` is false). The screen converts them to America/Detroit, so a summer reading of 5:00 PM EST is shown as 6:00 PM EDT. Open-Meteo timestamps are already Detroit wall time. The clock uses `Intl.DateTimeFormat` with `timeZone: "America/Detroit"`, so the TV's own time zone setting does not move the clock. A wrong TV clock still makes the time wrong, because the conversion starts from the device's UTC time.

## Repository layout

- `river-job/` Node 20 job: fetch USGS, build `river.json`, draw `river.png`.
- `.github/workflows/river.yml` hourly publish to GitHub Pages.
- `webos-app/` LG webOS app (HTML, CSS, and plain scripts).
- `roku/` archived BrightScript screensaver. See `roku/ARCHIVED.md`. It is not the app that runs on the LG.
- `docs/TEST_CHECKLIST.md` manual tests from the original Roku pass.
- `docs/screenshots/` put device screenshots here.

## Run the data job locally

```bash
cd river-job
npm ci
npm test
npm run render:fixture
```

`npm test` does not call USGS. It uses saved fixtures. `npm start` does call USGS, so run it at most once an hour. The job sends this User-Agent and no credentials:

`RiverClock/1.0 (https://github.com/DWasilewski3/RiverClock; hourly gage-height display)`

Output lands in `river-job/out/` (`river.json`, `river.png`, `index.html`). Review images are `river.png`, `river-gap.png`, and `river-empty.png`.

The chart is drawn from the full 15-minute series. `river.json` keeps about 100 downsampled points, including the first, last, minimum, and maximum. A gap longer than 72 minutes, which is the USGS default for this site, is drawn as a break rather than a line. The vertical scale auto-fits the data with 10 percent padding, and it will not zoom tighter than half a foot, so a quiet week does not look like a flood.

## Publish to GitHub Pages

The workflow file is already in the repo. Pages on a free account has to be a **public** repository. This repo is currently private.

1. On GitHub, open `DWasilewski3/RiverClock`.
2. Settings, General, Danger Zone, Change repository visibility, Make public.
3. Settings, Pages, Build and deployment, Source: **GitHub Actions**.
4. Push the `main` branch.
5. Actions, Update River Data, Run workflow. Leave the site id as `04125460`.
6. When the run is green, open:
   - https://dwasilewski3.github.io/RiverClock/
   - https://dwasilewski3.github.io/RiverClock/river.json
   - https://dwasilewski3.github.io/RiverClock/river.png

Confirm HTTP 200, `application/json` for the JSON, `image/png` for the PNG, and that `generatedAt` is within the last 90 minutes.

The workflow runs at minute 17 of every hour (`17 * * * *`) and can also be started by hand. `contents` is read-only. `pages: write` and `id-token: write` are the permissions GitHub's own Pages starter workflow uses. A second run waits instead of cancelling the deploy that is already in progress.

If the USGS request fails, the script exits before it writes files, the artifact is never uploaded, and the deploy job is skipped. The previous Pages deployment stays up. To prove that, run the workflow with site id `00000000`. The run should fail, and the existing `river.json` should be unchanged.

Scheduled runs can start late. That is normal for GitHub-hosted runners. The screen shows `STALE` when the gage reading is more than 3 hours old.

GitHub disables scheduled workflows in a public repo after 60 days without repository activity. Re-enable it from the Actions tab when GitHub shows the banner. A monthly calendar reminder is enough. This repo does not push empty commits to stay awake.

The Pages URLs are in `webos-app/js/config.js` as `pagesBase`. The archived Roku copy is `roku/source/config.bs`. If the GitHub username or repository name changes, change both files and reinstall the app.

## Put it on the LG TV

You need a free [LG Developer](https://webostv.developer.lge.com/) account, the Developer Mode app from the LG Content Store, and the webOS CLI on your computer. The TV and the computer have to be on the same network.

Developer Mode sessions last 1000 hours (about 42 days). When the timer runs out, webOS removes apps that were installed this way. Open Developer Mode and extend the session before that, or use the permanent install below.

1. On the TV: Home, LG Content Store, search **Developer Mode**, install it.
2. Open Developer Mode, sign in, turn **Dev Mode Status** on. The TV reboots.
3. Open Developer Mode again. Leave **Key Server** on. Write down the TV's IP address and the 6-character passphrase.
4. On the computer:

```bash
npm install -g @webos-tools/cli
ares-setup-device
```

Choose `add`. Name the device `lgtv`. IP is the TV's address. Port is `9922`. User is `prisoner`. Set it as the default. No password.

```bash
ares-novacom --device lgtv --getkey
ares-device --system-info --device lgtv
```

Type the passphrase exactly as the TV shows it. `ares-device` should print the model and webOS version.

```bash
cd webos-app
./scripts/deploy.sh lgtv
```

That packages `com.riverclock.app`, installs the `.ipk`, and launches it. The app then appears under Home, My Apps. Open it from there each time you want the sleep screen. Packaged files under `webos-app/build/` and `*.ipk` are gitignored.

To preview the layout on a computer, serve the folder and open it in a browser. A `file://` page cannot fetch the weather or the gage.

```bash
cd webos-app
python3 -m http.server 8765
```

Then open `http://127.0.0.1:8765/`. The screensaver guard does nothing in a desktop browser, because `WebOSServiceBridge` exists only on the TV.

### Keep the panel from turning itself off

RiverClock can refuse the screensaver. It cannot cancel the energy-saving power-off timer.

1. Settings, General, System (or All Settings, General).
2. Turn off the sleep timer.
3. Turn off Auto Power Off, Energy Saving auto-off, or any "turn off when idle" timer. The name depends on the firmware.

Leave the app in front. A press of the Back or Home button on the remote leaves it.

## Permanent install

Developer Mode is the supported path. A rooted TV with the [Homebrew Channel](https://github.com/webosbrew/webos-homebrew-channel) can keep the app without the 1000-hour timer and without an LG developer login.

Rooting is outside LG's support. It can void the warranty. A failed software root usually reboots back to stock. Writing to system partitions can brick the set. Do not factory-reset a rooted TV if you still want root: the exploit that worked today may be patched by the time you need it again.

This 55QNED80UQA ships on webOS 22, which the TV reports as webOS 7.x. Check the firmware before you try:

1. Settings, All Settings, General, About This TV.
2. Read the software version, which looks like `04.60.85`.

[SlopBro](https://github.com/throwaway96/slopbro) is the current userspace root for webOS 4 through 11, and a 50QNED80UQA on firmware `04.60.85` has been rooted with it. Firmware `04.60.92` and later on webOS 7 is reported patched. If About This TV shows `04.60.92` or newer, do not expect SlopBro to work, and do not downgrade firmware to chase it.

If the version is still in range, the published command is:

```bash
python3 slopbro.py --debug --webos-version 7 TV_IP
```

Accept the pairing prompt on the TV. When Homebrew Channel is installed, turn on its SSH server, uninstall the LG Developer Mode app, and install `webos-app/build/com.riverclock.app_*_all.ipk` from Homebrew Channel or with `ares-install` against the rooted SSH port. Homebrew's own docs cover that install. This repository does not carry the exploit.

## Archived Roku channel

`roku/` is the original screensaver, kept intact. `roku/ARCHIVED.md` says how it relates to the LG app. Build notes from the Roku pass:

```bash
cd roku
npm ci
cp .env.example .env
npm run deploy
```

`roku/.env` is gitignored. The channel calls `SetCertificatesFile("common:/certs/ca-bundle.crt")` and does not call `InitClientCertificates()`.

## Change the location

1. Pick a USGS site that actually publishes parameter `00065`. Confirm it on the USGS monitoring-location page before changing code.
2. In `river-job/src/config.js`, change `SITE_ID`, `LATITUDE`, and `LONGITUDE`.
3. In `webos-app/js/config.js`, change `siteId`, `latitude`, `longitude`, and rebuild `weatherUrl` with the same coordinates. The timezone stays `America/Detroit` unless you also change `webos-app/js/clock.js` and `river-job/src/detroitTime.js` together.
4. If you still ship the Roku channel, make the same edits in `roku/source/config.bs`.
5. Run `cd river-job && npm test`, reinstall the webOS app, and let the next Actions run publish the new gage.

## API volume

- Open-Meteo: every 30 minutes from the TV, about 48 calls a day. Failures back off through 1, 2, 4, 8, and 30 minutes, which stays under 100 calls a day even during an outage.
- USGS: the Actions cron is the only caller, 24 times a day, with a descriptive User-Agent. Tests and the TV never call USGS.

## Secrets

There are no API keys. `roku/.env` is gitignored. The webOS SSH key from `ares-novacom --getkey` stays in the CLI config on your computer, not in this repo. Before you push, search the tree:

```bash
git grep -i -e password -e secret -e api_key -e 'Bearer ' -- . ':(exclude)roku/.env.example' ':(exclude)README.md' ':(exclude)docs'
```

`git` on this Mac currently refuses to run until the Xcode license is accepted (`sudo xcodebuild -license`). After that, also search history:

```bash
git log --all -p -S 'ROKU_PASSWORD' -- .
```

The only password string that should appear is the placeholder in `roku/.env.example`.

## Common problems

| What you see | What to do |
| --- | --- |
| Actions run fails and Pages still shows the old chart | Working as designed. Read the failed log. A bad site id or a USGS timeout will do this. |
| Screen says STALE but numbers are present | The app is showing the last good `localStorage` cache. Check Wi-Fi, then wait one refresh. A gage reading older than 3 hours, or weather older than 2 hours, also sets STALE even when the latest fetch succeeded. |
| Chart box is empty, numbers are fine | The image request for `river.png` failed. Open the Pages URL in a browser. The JSON request and the image request are separate. |
| Clock is an hour off from the TV's clock | The clock is America/Detroit, not the TV time zone. If both are wrong by the same amount, set the TV's date and time. |
| LG fireworks or clock saver covers the app | The Luna screensaver guard did not register. Confirm the app was launched from the installed package, not a desktop browser. On webOS the guard subscribes to `registerScreenSaverRequest` and answers `ack: false`. |
| The TV turns itself off after a few hours | That is the panel auto-off timer, which the app cannot cancel. Turn it off in Settings. See the section above. |
| Sideload says the version is identical | Bump `version` in `webos-app/appinfo.json`, or remove the app on the TV and run `./scripts/deploy.sh` again. |
| Developer Mode apps disappear | The 1000-hour session expired. Extend it in the Developer Mode app, then install again. A rooted Homebrew install does not use that timer. |
| Scheduled workflow is off | Actions tab, re-enable the workflow. See the 60-day note above. |
| `npm test` in `river-job` cannot find `canvas` | `chartjs-node-canvas` installed on this machine. If a new machine fails, use that package's prebuilds or switch the renderer to `@napi-rs/canvas`. |

## Tests that already ran here

`cd river-job && npm test` — 31 tests, all passing, with no live USGS call.

The webOS scripts were syntax-checked with `node --check`, and a small driver checked Detroit offsets (including the 2026 daylight-saving bounds), weather-code text, backoff, stale age, and parsing of a saved `river.json`. They were not yet installed on the TV.
