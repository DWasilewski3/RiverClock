#!/usr/bin/env python3
"""Local setup screen for RiverClock. Binds to this computer only."""

from __future__ import annotations

import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import urllib.parse
import urllib.request
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SETUP = ROOT / "setup"
WEBOS = ROOT / "webos-app"
ROKU = ROOT / "roku"
CONFIG_JS = WEBOS / "js" / "config.js"
CONFIG_BS = ROKU / "source" / "config.bs"
HOST = "127.0.0.1"
USER_AGENT = "RiverClock/1.0 (https://github.com/DWasilewski3/RiverClock; hourly gage-height display)"

PLATFORMS = [
    {
        "id": "lg",
        "name": "LG webOS TV",
        "summary": "The full screen: clock, moon or sun, weather, gage, discharge, water temperature, and precipitation.",
    },
    {
        "id": "roku",
        "name": "Roku",
        "summary": "A live gage-height line. Discharge, water temperature, precipitation, the moon, the sun, and UV stay on the LG app.",
    },
    {
        "id": "samsung",
        "name": "Samsung Tizen",
        "summary": "The full screen, packed as its own widget. It does not replace the Samsung screensaver.",
    },
    {
        "id": "androidtv",
        "name": "Android TV",
        "summary": "The full screen, in its own Android TV app. It does not replace the Android screensaver.",
    },
    {
        "id": "firetv",
        "name": "Fire TV",
        "summary": "The full screen, in its own Fire TV app. It does not replace the Fire TV screensaver.",
    },
    {
        "id": "appletv",
        "name": "Apple TV",
        "summary": "The full screen, in its own tvOS app. It does not replace the Apple TV screensaver.",
    },
]

PINE = {
    "siteId": "04125460",
    "name": "PINE RIVER AT HIGH SCHOOL BRIDGE NR HOXEYVILLE, MI",
    "latitude": 44.19334009,
    "longitude": -85.7697863,
}

LG_WEATHER = {
    "current": "temperature_2m,apparent_temperature,weather_code,wind_speed_10m,is_day,uv_index",
    "hourly": "temperature_2m,wind_speed_10m,rain,showers,snowfall,precipitation,weather_code",
    "daily": "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunrise,sunset",
    "temperature_unit": "fahrenheit",
    "wind_speed_unit": "mph",
    "precipitation_unit": "inch",
    "forecast_days": "5",
    "forecast_hours": "24",
}

ROKU_WEATHER = {
    "current": "temperature_2m,apparent_temperature,weather_code,wind_speed_10m,is_day",
    "daily": "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max",
    "temperature_unit": "fahrenheit",
    "wind_speed_unit": "mph",
    "forecast_days": "5",
}


def forecast_url(latitude, longitude, timezone, extra):
    params = {
        "latitude": f"{latitude:.6f}".rstrip("0").rstrip("."),
        "longitude": f"{longitude:.6f}".rstrip("0").rstrip("."),
        "timezone": timezone,
    }
    params.update(extra)
    return "https://api.open-meteo.com/v1/forecast?" + urllib.parse.urlencode(params)


def usgs_iv_url(site_id, parameters):
    return (
        "https://waterservices.usgs.gov/nwis/iv/?format=json&sites="
        + urllib.parse.quote(site_id)
        + "&parameterCd="
        + parameters
        + "&period=P7D"
    )


def fetch(url):
    request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT, "Accept": "application/json"})
    with urllib.request.urlopen(request, timeout=30) as response:
        return response.read()


def parse_rdb(body):
    sites = []
    header = None
    for raw in body.decode("utf-8", "replace").splitlines():
        if not raw or raw.startswith("#"):
            continue
        parts = raw.split("\t")
        if header is None:
            header = parts
            continue
        if parts and all(re.fullmatch(r"\d+s", part) for part in parts):
            continue
        if len(parts) < len(header):
            continue
        row = dict(zip(header, parts))
        site_id = row.get("site_no", "").strip()
        try:
            latitude = float(row.get("dec_lat_va", ""))
            longitude = float(row.get("dec_long_va", ""))
        except ValueError:
            continue
        if not re.fullmatch(r"\d{8,15}", site_id):
            continue
        sites.append({
            "siteId": site_id,
            "name": row.get("station_nm", "").strip(),
            "latitude": latitude,
            "longitude": longitude,
        })
    return sites


def search_sites(state, name):
    params = urllib.parse.urlencode({
        "format": "rdb",
        "stateCd": state,
        "siteName": name,
        "siteNameMatchOperator": "any",
        "parameterCd": "00065",
        "siteStatus": "active",
        "hasDataTypeCd": "iv",
    })
    body = fetch("https://waterservices.usgs.gov/nwis/site/?" + params)
    return parse_rdb(body)


def lookup_timezone(latitude, longitude):
    url = (
        "https://api.open-meteo.com/v1/forecast?latitude="
        + urllib.parse.quote(str(latitude))
        + "&longitude="
        + urllib.parse.quote(str(longitude))
        + "&current=temperature_2m&timezone=auto&forecast_days=1"
    )
    payload = json.loads(fetch(url).decode("utf-8"))
    zone = payload.get("timezone") or ""
    if not re.fullmatch(r"[A-Za-z0-9_+\-/]{1,64}", zone):
        raise ValueError("Open-Meteo did not return a timezone")
    return zone


def replace_js_string(text, key, value):
    encoded = json.dumps(value)
    pattern = re.compile(rf"({re.escape(key)}:\s*)\"(?:\\.|[^\"\\])*\"")
    updated, count = pattern.subn(lambda match: match.group(1) + encoded, text, count=1)
    if count != 1:
        raise ValueError(f"Could not update {key}")
    return updated


def replace_js_number(text, key, value):
    rendered = f"{value:.6f}".rstrip("0").rstrip(".")
    pattern = re.compile(rf"({re.escape(key)}:\s*)-?\d+(?:\.\d+)?")
    updated, count = pattern.subn(lambda match: match.group(1) + rendered, text, count=1)
    if count != 1:
        raise ValueError(f"Could not update {key}")
    return updated


def write_text(path, text):
    temporary = path.with_suffix(path.suffix + ".tmp")
    temporary.write_text(text, encoding="utf-8")
    temporary.replace(path)


def save_site(site):
    zone = lookup_timezone(site["latitude"], site["longitude"])
    js = CONFIG_JS.read_text(encoding="utf-8")
    js = replace_js_string(js, "siteId", site["siteId"])
    js = replace_js_number(js, "latitude", site["latitude"])
    js = replace_js_number(js, "longitude", site["longitude"])
    js = replace_js_string(js, "timeZone", zone)
    js = replace_js_string(js, "usgsUrl", usgs_iv_url(site["siteId"], "00065,00060,00010"))
    js = replace_js_string(js, "weatherUrl", forecast_url(site["latitude"], site["longitude"], zone, LG_WEATHER))
    write_text(CONFIG_JS, js)

    bs = CONFIG_BS.read_text(encoding="utf-8")
    bs = replace_js_string(bs, "siteId", site["siteId"])
    bs = replace_js_number(bs, "latitude", site["latitude"])
    bs = replace_js_number(bs, "longitude", site["longitude"])
    bs = replace_js_string(bs, "timeZone", zone)
    bs = replace_js_string(bs, "usgsUrl", usgs_iv_url(site["siteId"], "00065"))
    bs = replace_js_string(bs, "weatherUrl", forecast_url(site["latitude"], site["longitude"], zone, ROKU_WEATHER))
    write_text(CONFIG_BS, bs)
    saved = dict(site)
    saved["timeZone"] = zone
    return saved


def read_current():
    text = CONFIG_JS.read_text(encoding="utf-8")
    def string(key):
        match = re.search(rf"{key}:\s*\"((?:\\.|[^\"\\])*)\"", text)
        return json.loads(f"\"{match.group(1)}\"") if match else ""
    def number(key):
        match = re.search(rf"{key}:\s*(-?\d+(?:\.\d+)?)", text)
        return float(match.group(1)) if match else None
    return {
        "siteId": string("siteId"),
        "latitude": number("latitude"),
        "longitude": number("longitude"),
        "timeZone": string("timeZone"),
    }


def valid_site(payload):
    if not isinstance(payload, dict):
        raise ValueError("Missing site")
    site_id = str(payload.get("siteId") or "")
    name = str(payload.get("name") or "").strip()
    if not re.fullmatch(r"\d{8,15}", site_id):
        raise ValueError("That site number is not valid")
    if not name or len(name) > 120 or any(ord(ch) < 32 for ch in name):
        raise ValueError("That site name is not valid")
    latitude = float(payload.get("latitude"))
    longitude = float(payload.get("longitude"))
    if not (-90 <= latitude <= 90 and -180 <= longitude <= 180):
        raise ValueError("Those coordinates are not valid")
    return {"siteId": site_id, "name": name, "latitude": latitude, "longitude": longitude}


def open_terminal(lines):
    if sys.platform == "win32":
        handle, name = tempfile.mkstemp(prefix="riverclock-", suffix=".bat")
        with os.fdopen(handle, "w", newline="\r\n") as handle_file:
            handle_file.write("@echo off\r\n")
            for line in lines:
                handle_file.write(line + "\r\n")
            handle_file.write("echo.\r\necho You can close this window.\r\npause\r\n")
        subprocess.Popen(["cmd", "/c", "start", "RiverClock", name])
        return
    handle, name = tempfile.mkstemp(prefix="riverclock-", suffix=".sh")
    with os.fdopen(handle, "w", encoding="utf-8") as handle_file:
        handle_file.write("#!/bin/sh\nset -e\n")
        for line in lines:
            handle_file.write(line + "\n")
        handle_file.write("echo\necho You can close this window.\n")
    os.chmod(name, 0o755)
    if sys.platform == "darwin":
        subprocess.Popen(["osascript", "-e", "tell application \"Terminal\" to do script " + json.dumps(name)])
        return
    subprocess.Popen(["sh", name])


def install_lg(device):
    if not re.fullmatch(r"[A-Za-z0-9_-]{1,32}", device or ""):
        raise ValueError("Use a short device name such as lgtv")
    if shutil.which("ares-package") is None or shutil.which("ares-novacom") is None:
        raise ValueError(
            "The webOS CLI is not installed yet. On this computer run: "
            "npm install -g --prefix \"$HOME/.local\" @webos-tools/cli "
            "and put $HOME/.local/bin on your PATH. Do not use sudo."
        )
    webos = str(WEBOS)
    if sys.platform == "win32":
        lines = [
            f'cd /d "{webos}"',
            f"ares-novacom --device {device} --getkey",
            "if errorlevel 1 exit /b 1",
            "ares-package . --outdir build --no-minify",
            "if errorlevel 1 exit /b 1",
            "for /f \"delims=\" %%F in ('dir /b /o-d build\\com.riverclock.app_*_all.ipk') do set IPK=build\\%%F& goto install",
            ":install",
            f"ares-install --device {device} %IPK%",
            f"ares-launch --device {device} com.riverclock.app",
        ]
    else:
        lines = [
            f"cd {json.dumps(webos)}",
            f"ares-novacom --device {json.dumps(device)} --getkey",
            f"./scripts/deploy.sh {json.dumps(device)}",
        ]
    open_terminal(lines)
    return "A terminal is open. Type the 6-character passphrase from the TV. The install continues after that."


def install_roku(ip_address, password):
    if not re.fullmatch(r"[0-9.]{7,15}", ip_address or ""):
        raise ValueError("Enter the Roku IP address")
    if not password or len(password) > 80 or any(ord(ch) < 32 for ch in password):
        raise ValueError("Enter the Roku developer password")
    if shutil.which("npm") is None:
        raise ValueError("Node.js is not installed yet. Get it from https://nodejs.org/")
    env_path = ROKU / ".env"
    env_path.write_text(f"ROKU_IP={ip_address}\nROKU_PASSWORD={password}\n", encoding="utf-8")
    if sys.platform == "win32":
        lines = [f'cd /d "{ROKU}"', "npm install", "npm run deploy"]
    else:
        lines = [f"cd {json.dumps(str(ROKU))}", "npm install", "npm run deploy"]
    open_terminal(lines)
    return "A terminal is open. It installs the Roku tools if needed, then sideloads the channel. The channel shows gage height only."


def android_sdk():
    env = os.environ.get("ANDROID_HOME") or os.environ.get("ANDROID_SDK_ROOT")
    if env:
        return Path(env)
    for candidate in (
        Path.home() / "Library" / "Android" / "sdk",
        Path.home() / "AppData" / "Local" / "Android" / "Sdk",
    ):
        if candidate.is_dir():
            return candidate
    return None


def find_adb():
    found = shutil.which("adb")
    if found:
        return found
    sdk = android_sdk()
    if sdk is None:
        return None
    name = "adb.exe" if sys.platform == "win32" else "adb"
    candidate = sdk / "platform-tools" / name
    return str(candidate) if candidate.is_file() else None


def install_samsung():
    if shutil.which("tizen") is None:
        raise ValueError(
            "Tizen Studio is not installed yet. Get it from "
            "https://developer.tizen.org/development/tizen-studio/download "
            "and create a Samsung certificate. This app does not replace the Samsung screensaver."
        )
    if sys.platform == "win32":
        lines = [f'cd /d "{ROOT}"', "python scripts\\sync-display.py", "tizen package -t wgt -- samsung"]
    else:
        lines = [f"cd {json.dumps(str(ROOT))}", "sh samsung/package.sh"]
    open_terminal(lines)
    return "A terminal is open. It builds the Samsung widget. Install the .wgt with your Samsung certificate. This app does not replace the Samsung screensaver."


def install_android_tv(platform, ip_address):
    adb = find_adb()
    if adb is None:
        raise ValueError("adb is not installed yet. Install Android platform-tools, then connect the TV.")
    ip_address = (ip_address or "").strip()
    if ip_address and not re.fullmatch(r"[0-9.]{7,15}(:\d{1,5})?", ip_address):
        raise ValueError("Enter the TV IP address, or leave it blank if adb already sees the TV")
    flavor = "firetv" if platform == "firetv" else "androidtv"
    apk = f"android/app/build/outputs/apk/{flavor}/debug/app-{flavor}-debug.apk"
    sdk = android_sdk()
    if sys.platform == "win32":
        lines = [f'cd /d "{ROOT}"']
        if sdk:
            lines.append(f"set ANDROID_HOME={sdk}")
        lines.append("python scripts\\sync-display.py")
        lines.append(f'cd /d "{ROOT}\\android"')
        lines.append("gradle assemble" + ("FiretvDebug" if flavor == "firetv" else "AndroidtvDebug"))
    else:
        lines = [f"cd {json.dumps(str(ROOT))}"]
        if sdk:
            lines.append(f"export ANDROID_HOME={json.dumps(str(sdk))}")
        lines.append(f"sh android/package.sh {flavor}")
    adb_cmd = f'"{adb}"' if sys.platform == "win32" else json.dumps(adb)
    if ip_address:
        lines.append(f"{adb_cmd} connect {ip_address}")
    lines.append(f"{adb_cmd} install -r {apk}")
    open_terminal(lines)
    name = "Fire TV" if flavor == "firetv" else "Android TV"
    return f"A terminal is open. It builds the {name} app and sideloads it. Open RiverClock from the app row. It does not replace the screensaver."


def install_apple():
    if sys.platform != "darwin" or not Path("/Applications/Xcode.app").is_dir():
        raise ValueError("Xcode on a Mac is required. Open appletv/RiverClock.xcodeproj, sign in with an Apple ID, and run it on the Apple TV.")
    project = ROOT / "appletv" / "RiverClock.xcodeproj"
    lines = [
        f"cd {json.dumps(str(ROOT))}",
        "python3 scripts/sync-display.py",
        f"open {json.dumps(str(project))}",
    ]
    open_terminal(lines)
    return "Xcode is opening the Apple TV app. Sign in with an Apple ID and run it on the Apple TV. This is not an App Store submission, and it does not replace the Apple TV screensaver."


class Handler(BaseHTTPRequestHandler):
    def log_message(self, fmt, *args):
        print("[RiverClock]", fmt % args)

    def send_json(self, status, payload):
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def send_file(self, path, content_type):
        if not path.is_file():
            self.send_error(404)
            return
        data = path.read_bytes()
        self.send_response(200)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(data)

    def read_json(self):
        length = int(self.headers.get("Content-Length") or "0")
        if length <= 0 or length > 20000:
            raise ValueError("Missing request")
        return json.loads(self.rfile.read(length).decode("utf-8"))

    def do_GET(self):
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path
        if path in ("/", "/index.html"):
            self.send_file(SETUP / "index.html", "text/html; charset=utf-8")
            return
        if path == "/style.css":
            self.send_file(SETUP / "style.css", "text/css; charset=utf-8")
            return
        if path == "/api/platforms":
            self.send_json(200, {"platforms": PLATFORMS, "current": read_current(), "defaultSite": PINE})
            return
        if path == "/api/search":
            query = urllib.parse.parse_qs(parsed.query)
            state = (query.get("state") or [""])[0].upper()
            name = (query.get("name") or [""])[0].strip()
            if not re.fullmatch(r"[A-Z]{2}", state):
                self.send_json(400, {"error": "Choose a state"})
                return
            if len(name) < 2 or len(name) > 60:
                self.send_json(400, {"error": "Enter at least two letters of the river or bridge"})
                return
            try:
                sites = search_sites(state, name)
            except Exception as error:
                self.send_json(502, {"error": f"USGS did not answer: {error}"})
                return
            self.send_json(200, {"sites": sites[:25]})
            return
        if path.startswith("/clock/"):
            relative = path[len("/clock/"):] or "index.html"
            target = (WEBOS / relative).resolve()
            if WEBOS.resolve() not in target.parents and target != WEBOS.resolve():
                self.send_error(403)
                return
            kind = {
                ".html": "text/html; charset=utf-8",
                ".js": "text/javascript; charset=utf-8",
                ".css": "text/css; charset=utf-8",
                ".json": "application/json; charset=utf-8",
                ".png": "image/png",
                ".svg": "image/svg+xml",
            }.get(target.suffix.lower(), "application/octet-stream")
            self.send_file(target, kind)
            return
        self.send_error(404)

    def do_POST(self):
        parsed = urllib.parse.urlparse(self.path)
        try:
            payload = self.read_json()
            if parsed.path == "/api/save":
                saved = save_site(valid_site(payload))
                self.send_json(200, {"ok": True, "site": saved})
                return
            if parsed.path == "/api/install":
                platform = payload.get("platform")
                if platform == "lg":
                    message = install_lg(str(payload.get("device") or "lgtv"))
                elif platform == "roku":
                    message = install_roku(str(payload.get("ip") or ""), str(payload.get("password") or ""))
                elif platform == "samsung":
                    message = install_samsung()
                elif platform in ("androidtv", "firetv"):
                    message = install_android_tv(platform, str(payload.get("ip") or ""))
                elif platform == "appletv":
                    message = install_apple()
                else:
                    raise ValueError("That TV is not available")
                self.send_json(200, {"ok": True, "message": message})
                return
        except ValueError as error:
            self.send_json(400, {"error": str(error)})
            return
        except Exception as error:
            self.send_json(500, {"error": str(error)})
            return
        self.send_error(404)


def main():
    server = ThreadingHTTPServer((HOST, 0), Handler)
    port = server.server_address[1]
    url = f"http://{HOST}:{port}/"
    print(f"RiverClock setup is at {url}")
    if os.environ.get("RC_NO_OPEN") != "1":
        webbrowser.open(url)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nStopped.")


if __name__ == "__main__":
    main()
