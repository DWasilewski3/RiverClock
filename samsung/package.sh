#!/bin/sh
# Build the Samsung widget. A Samsung certificate is required before a TV will install it.
set -e
cd "$(dirname "$0")/.."
python3 scripts/sync-display.py
cd samsung
if ! command -v tizen >/dev/null 2>&1; then
  echo "Tizen Studio is required to build the widget."
  echo "Install it from https://developer.tizen.org/development/tizen-studio/download"
  echo "Create a Samsung certificate in Certificate Manager, then run this script again."
  exit 1
fi
tizen package -t wgt -- .
echo "The widget is the .wgt in this folder. Install it with the Tizen device manager."
echo "RiverClock does not replace the Samsung screensaver."
