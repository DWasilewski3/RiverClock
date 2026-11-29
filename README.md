# RiverClock

A dark sleep screen for an LG webOS TV. It shows a 12-hour clock in America/Detroit, the weather at the Pine River gage near Hoxeyville, Michigan, and the last saved week of that gage.

Open it from **Home, My Apps**. LG will not let it replace the system screensaver. While it is in front it refuses the screensaver. It cannot cancel the TV’s auto-off timer, so turn that off before leaving it on overnight.

Nothing here uses an API key, a paid host, or analytics.

## What you will see

- Clock and date, top left. The clock updates on the minute.
- Top center: at night, the moon phase with its name and the next sunrise. During the day, a sun with the current UV index and the next sunset.
- Weather, top right: temperature, feels-like, conditions, wind, and five days of high, low, and precipitation chance.
- River, along the bottom: station name, gage height in feet, rising / falling / steady, the observation time, and a 7-day chart. Gage height, discharge in cubic feet per second, and water temperature in °F are separate colors. The discharge line is an hourly average.
- Precipitation, beside the river chart: the next 24 hours as bars for rain, showers, snow, or mixed, plus temperature and wind. Bar heights are inches.
- Footer: `Weather data by Open-Meteo.com` and the time of the last refresh.
- `STALE` in amber when a fetch fails, when weather is older than 2 hours, or when the gage reading is older than 3 hours.
- The layout shifts a few pixels every 5 minutes.

Steady means the gage moved less than 0.05 ft over the previous 3 hours.

The gage is USGS site `04125460`, Pine River at High School Bridge near Hoxeyville. Weather, sunrise, sunset, and UV use latitude 44.1933 and longitude -85.7698. The clock stays on America/Detroit even if the TV is set to another zone. A wrong TV clock still makes the time wrong, because the conversion starts from the TV’s UTC time.

## Install on the TV

You need a free [LG Developer](https://webostv.developer.lge.com/) account, the Developer Mode app from the LG Content Store, and the webOS CLI. The TV and the computer have to be on the same network.

Developer Mode lasts 1000 hours, about 42 days. Extend the session in the Developer Mode app before it runs out, or webOS deletes the app. The same steps are written out in [docs/lg-tv-setup.md](docs/lg-tv-setup.md).

1. On the TV: Content Store, install **Developer Mode**. Sign in, turn **Dev Mode Status** on, and let the TV reboot.
2. Open Developer Mode again. Leave **Key Server** on. Write down the IP address and the 6-character passphrase.
3. On the computer:

```bash
npm install -g @webos-tools/cli
ares-setup-device
```

Choose `add`. Name it `lgtv`. Port `9922`. User `prisoner`. No password. Set it as the default.

```bash
ares-novacom --device lgtv --getkey
ares-device --system-info --device lgtv
cd webos-app
./scripts/deploy.sh lgtv
```

Type the passphrase exactly as the TV shows it. The script installs `com.riverclock.app` and opens it. After that, launch it from **Home, My Apps**. There is no supported way to make it start by itself.

The computer is only needed for that install. The TV then fetches weather, UV, and sunrise and sunset on its own, every 30 minutes. The river chart is the file shipped in the app, `webos-app/data/river.json`. Install again when you want a newer week of gage readings.

### Keep the panel on

1. Settings, General, System (or All Settings, General).
2. Turn off the sleep timer.
3. Turn off Auto Power Off, Energy Saving auto-off, or any timer that turns the panel off when idle.

**Home** or **Back** leaves the app.

### A second LG

Give each TV its own device name, IP, and passphrase. Each set has its own 1000-hour timer. The same package installs on every webOS TV that can run Developer Mode:

```bash
ares-setup-device
ares-novacom --device lgtv-bedroom --getkey
cd webos-app
./scripts/deploy.sh lgtv-bedroom
```

The screen is a 1920×1080 stage scaled to the panel, so 1080p and 4K LGs share one build. Screen size does not need a separate package. A Roku, Samsung, Fire TV, or Android TV cannot install this package. The old Roku channel is archived in `roku/` and is not this app.

Every TV shows the same river, the same coordinates, and America/Detroit. A different gage means a new `webos-app/js/config.js`, a new `webos-app/data/river.json`, and a new install.

## Preview on a computer

A `file://` page cannot fetch the weather.

```bash
cd webos-app
python3 -m http.server 8765
```

Open `http://127.0.0.1:8765/`. The screensaver guard does nothing in a desktop browser.

## If something goes wrong

| What you see | What to do |
| --- | --- |
| The LG clock or fireworks covers the app | Open the installed app from My Apps. A desktop preview cannot refuse the screensaver. |
| The TV turns itself off after a few hours | Turn off the panel auto-off timer. The app cannot cancel it. |
| `STALE`, with numbers still on screen | The last good reading is still cached. Check the TV’s Wi-Fi. Weather older than 2 hours, or a gage reading older than 3 hours, also sets `STALE`. |
| The gage chart says No river data | `webos-app/data/river.json` is missing or has no points. Rebuild that file and install again. |
| The clock is an hour off from the TV clock | The clock is America/Detroit. If both are wrong by the same amount, set the TV’s date and time. |
| Install says the version is identical | Raise `version` in `webos-app/appinfo.json`, or delete the app on the TV and run `./scripts/deploy.sh` again. |
| The app disappears after about 42 days | The Developer Mode session expired. Extend it, then install again. |

## What else is in the repo

- `webos-app/` is the LG app.
- `river-job/` builds the gage file. `npm test` in that folder does not call USGS.
- `.github/workflows/river.yml` can publish a gage file to GitHub Pages. The LG app does not request it.
- `roku/` is the archived Roku channel.
