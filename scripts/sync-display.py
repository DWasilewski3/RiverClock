#!/usr/bin/env python3
"""Copy the LG screen into the other TV packages.

webOS-only files stay behind: appinfo.json and the webOS icons.
The clock source remains webos-app/.
"""

from __future__ import annotations

import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
WEBOS = ROOT / "webos-app"
TARGETS = (
    ROOT / "samsung",
    ROOT / "android" / "app" / "src" / "main" / "assets" / "www",
    ROOT / "appletv" / "RiverClock" / "www",
)
FOLDERS = ("css", "js", "data")


def sync_into(dest: Path) -> None:
    dest.mkdir(parents=True, exist_ok=True)
    shutil.copy2(WEBOS / "index.html", dest / "index.html")
    for folder in FOLDERS:
        source = WEBOS / folder
        target = dest / folder
        if target.exists():
            shutil.rmtree(target)
        shutil.copytree(source, target)


def main() -> None:
    for dest in TARGETS:
        sync_into(dest)
        print(f"Copied the screen to {dest.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
