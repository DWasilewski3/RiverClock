# Put RiverClock on the LG TV

LG will not let this app replace the system screensaver. You open it from **Home, My Apps**. Once it is in front, it stays up and refuses the screensaver. It cannot stop the TV’s own auto-off timer. Turn that off in **Settings, General, System**: disable the sleep timer and Auto Power Off or Energy Saving auto-off. The name varies by firmware. **Home** or **Back** leaves the app.

The computer is only needed to install. After that the TV needs its own internet. It reads weather, UV, the moon, sunrise and sunset, and the USGS gage itself, every 30 minutes. The river file inside the app is only the fallback until that first USGS read succeeds.

Developer Mode lasts 1000 hours, about 42 days. When the timer runs out, webOS removes apps installed this way. Open Developer Mode and extend the session before that. There is no supported way to make the app launch by itself.

## Install

You need a free [LG Developer](https://webostv.developer.lge.com/) account, the Developer Mode app from the LG Content Store, and the webOS CLI on your computer. The TV and the computer have to be on the same network.

1. Install **Developer Mode** from the LG Content Store. Sign in, turn **Dev Mode Status** on, and let the TV reboot.
2. Open Developer Mode again. Leave **Key Server** on. Write down the TV’s IP address and the 6-character passphrase.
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

Type the passphrase exactly as the TV shows it. The script installs the app and opens it. It then lives under **Home, My Apps**. Open it from there each time you want the sleep screen.

## A second LG

Use a different device name for each set (`lgtv-living`, `lgtv-bedroom`). Each TV has its own IP, its own passphrase, and its own 1000-hour timer. The same account and the same package install on each one:

```bash
ares-setup-device
ares-novacom --device lgtv-bedroom --getkey
cd webos-app
./scripts/deploy.sh lgtv-bedroom
```

The layout is a 1920×1080 stage scaled to the screen, so a 4K panel and a 1080p panel use the same build. This package is a webOS app. A Roku, Samsung, Fire TV, Android TV, or Apple TV cannot install it. Those sets have their own packages.
