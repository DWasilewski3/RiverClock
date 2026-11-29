# RiverClock

A dark sleep screen for an LG webOS TV. It shows a 12-hour clock in America/Detroit, the weather at the Pine River gage near Hoxeyville, Michigan, and the last saved week of that gage.

The picture guide for installing it is [dwasilewski3.github.io/RiverClock](https://dwasilewski3.github.io/RiverClock/).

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

The gage starts as USGS site `04125460`, Pine River at High School Bridge near Hoxeyville. Weather, sunrise, sunset, and UV use that site’s coordinates. The clock uses the timezone saved with the site, which is America/Detroit for Pine River, even if the TV is set to another zone. A wrong TV clock still makes the time wrong, because the conversion starts from the TV’s UTC time.

## Install on the TV

You need a free [LG Developer](https://webostv.developer.lge.com/) account, the Developer Mode app from the LG Content Store, and the webOS CLI. The TV and the computer have to be on the same network.

Developer Mode lasts 1000 hours, about 42 days. Extend the session in the Developer Mode app before it runs out, or webOS deletes the app. The same steps are written out in [docs/lg-tv-setup.md](docs/lg-tv-setup.md).

1. On the TV: Content Store, install **Developer Mode**. Sign in, turn **Dev Mode Status** on, and let the TV reboot.
2. Open Developer Mode again. Leave **Key Server** on. Write down the IP address and the 6-character passphrase.
3. On the computer:

```bash
npm install -g --prefix "$HOME/.local" @webos-tools/cli
export PATH="$HOME/.local/bin:$PATH"
ares-setup-device
```

This puts the tools in your home folder. A global install into `/usr/local` fails with `EACCES` on a Mac, and `sudo` is not the fix.

Choose `add`. Name it `lgtv`. Port `9922`. User `prisoner`. No password. Set it as the default.

```bash
ares-novacom --device lgtv --getkey
ares-device --system-info --device lgtv
cd webos-app
./scripts/deploy.sh lgtv
```

Type the passphrase exactly as the TV shows it. The script installs `com.riverclock.app` and opens it. After that, launch it from **Home, My Apps**. There is no supported way to make it start by itself.

The computer is only needed for that install. The TV then fetches weather, UV, sunrise and sunset, and the USGS gage on its own, every 30 minutes. `webos-app/data/river.json` is only the picture shown until the first USGS read succeeds. A failed read keeps the last good week and marks it `STALE` when the reading is older than 3 hours.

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

The screen is a 1920×1080 stage scaled to the panel, so 1080p and 4K LGs share one build. Screen size does not need a separate package. A Roku, Samsung, Fire TV, Android TV, or Apple TV cannot install this LG package. Each of those has its own package, described below.

Every TV shows the river saved by the setup screen. Until you choose another site, that is Pine River in America/Detroit. Saving a site rewrites `webos-app/js/config.js` and `roku/source/config.bs`. The bundled `webos-app/data/river.json` is only the first picture, until USGS answers.

## On your computer

Double-click `Start RiverClock.command` on a Mac, or `Start RiverClock.bat` on Windows. Python 3 has to be installed. If it is missing, the window points to [python.org](https://www.python.org/downloads/). Node is not needed until you install on an LG or a Roku.

The setup screen asks for a state and a river or bridge, searches active USGS gage-height sites, and saves the one you pick. Pine River at High School Bridge is the offered default. Then it can show the clock fullscreen on this computer, or open the install for an LG TV, a Roku, a Samsung TV, an Android TV, a Fire TV, or an Apple TV.

On a Mac, add `Start RiverClock.command` in System Settings, General, Login Items so it opens after you sign in. On Windows, press Windows+R, type `shell:startup`, and put a shortcut to `Start RiverClock.bat` in that folder. The clock stays on this computer only while you are signed in.

This cannot be the lock screen. Locking a Mac still shows Apple’s lock screen. Locking Windows still shows the Windows lock screen. This download does not add a screensaver.

A `file://` page cannot fetch the weather. The starter serves the clock on this computer. The screensaver guard does nothing in a desktop browser.

## If something goes wrong

| What you see | What to do |
| --- | --- |
| The LG clock or fireworks covers the app | Open the installed app from My Apps. A desktop preview cannot refuse the screensaver. |
| The TV turns itself off after a few hours | Turn off the panel auto-off timer. The app cannot cancel it. |
| `STALE`, with numbers still on screen | The last good reading is still cached. Check the TV’s Wi-Fi. Weather older than 2 hours, or a gage reading older than 3 hours, also sets `STALE`. |
| The gage chart says No river data | USGS did not answer, and `webos-app/data/river.json` is missing or has no points. Check the TV’s Wi-Fi. The last good week stays on screen after the first successful read. |
| The clock is an hour off from the TV clock | The clock uses the timezone saved with the site. Pine River is America/Detroit. If both clocks are wrong by the same amount, set the TV’s date and time. |
| Install says the version is identical | Raise `version` in `webos-app/appinfo.json`, or delete the app on the TV and run `./scripts/deploy.sh` again. |
| The app disappears after about 42 days | The Developer Mode session expired. Extend it, then install again. |

## What else is in the repo

- `webos-app/` is the LG app and the only copy of the full screen. `scripts/sync-display.py` copies that screen into the other packages and leaves out `appinfo.json` and the webOS icons.
- `samsung/` is the Tizen widget. `samsung/package.sh` builds a `.wgt` when Tizen Studio is installed. A Samsung certificate is required before the TV will install it. It does not replace the Samsung screensaver.
- `android/` builds two apps from one project: `com.riverclock.androidtv` and `com.riverclock.firetv`. Sideload the matching APK with `adb`. Neither app replaces that TV’s screensaver.
- `appletv/` is the tvOS app, bundle id `com.riverclock.appletv`. Open it in Xcode, sign in with an Apple ID, and run it on the Apple TV. That is not an App Store submission, and it does not replace the Apple TV screensaver.
- `river-job/` builds the gage file. `npm test` in that folder does not call USGS.
- `.github/workflows/river.yml` publishes the setup guide to GitHub Pages. No app requests that page. Each TV app reads USGS itself.
- `roku/` is the Roku channel. It draws a live gage-height line from USGS. Discharge, water temperature, precipitation, the moon, the sun, and UV are on the full-screen apps.

Not every platform and feature has been thoroughly tested. Feedback, [issues](https://github.com/DWasilewski3/RiverClock/issues), and [pull requests](https://github.com/DWasilewski3/RiverClock/pulls) are welcome.
