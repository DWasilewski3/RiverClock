#!/bin/sh
# Package RiverClock and install it on a TV already registered with ares-setup-device.
# Usage: ./scripts/deploy.sh [device-name]
set -eu
cd "$(dirname "$0")/.."
DEVICE="${1:-lgtv}"
mkdir -p build
ares-package . --outdir ./build --no-minify
IPK=$(find ./build -name 'com.riverclock.app_*_all.ipk' | sort | tail -n 1)
if [ -z "$IPK" ]; then
  echo "ares-package did not write an ipk" >&2
  exit 1
fi
ares-install --device "$DEVICE" "$IPK"
ares-launch --device "$DEVICE" com.riverclock.app
