#!/bin/sh
# Build the Android TV and Fire TV debug APKs. Pass androidtv or firetv to build one.
set -e
cd "$(dirname "$0")/.."
python3 scripts/sync-display.py
cd android
if [ -z "$JAVA_HOME" ] && [ -d /opt/homebrew/opt/openjdk/libexec/openjdk.jdk/Contents/Home ]; then
  export JAVA_HOME=/opt/homebrew/opt/openjdk/libexec/openjdk.jdk/Contents/Home
fi
if [ -z "$ANDROID_HOME" ] && [ -d "$HOME/Library/Android/sdk" ]; then
  export ANDROID_HOME="$HOME/Library/Android/sdk"
fi
if [ -z "$ANDROID_HOME" ] || [ ! -d "$ANDROID_HOME" ]; then
  echo "The Android SDK is not installed."
  echo "Install Android Studio or the command-line tools, then run this script again."
  exit 1
fi
printf 'sdk.dir=%s\n' "$ANDROID_HOME" > local.properties
flavor="$1"
if [ "$flavor" = "androidtv" ]; then
  gradle assembleAndroidtvDebug
elif [ "$flavor" = "firetv" ]; then
  gradle assembleFiretvDebug
else
  gradle assembleAndroidtvDebug assembleFiretvDebug
fi
echo "Android TV: app/build/outputs/apk/androidtv/debug/app-androidtv-debug.apk"
echo "Fire TV: app/build/outputs/apk/firetv/debug/app-firetv-debug.apk"
echo "Sideload with adb. Neither app replaces the TV screensaver."
