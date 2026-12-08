#!/usr/bin/env bash
# BASE_APK OUT_APK; Android SDK build-tools, android.jar and a test-only keystore.
set -euo pipefail
mod=$(cd "$(dirname "$0")" && pwd)
base=$(realpath "$1")
out=$(realpath -m "$2")
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
: "${BUILD_TOOLS:?}" "${ANDROID_JAR:?}" "${TEST_KEYSTORE:?}"
python3 "$mod/stage.py" "$base" "$work/assets"
mkdir -p "$work/res/drawable-nodpi" "$work/classes" "$work/dex"
cp "$work/assets/assets/ui/icon.png" "$work/res/drawable-nodpi/pond.png"
rm "$work/assets/assets/ui/icon.png"
"$BUILD_TOOLS/aapt" package -f -M "$mod/android/AndroidManifest.xml" -S "$work/res" -A "$work/assets" -I "$ANDROID_JAR" -F "$work/raw.apk"
if [[ -n "${ECJ_JAR:-}" ]]; then
  java -jar "$ECJ_JAR" -source 1.8 -target 1.8 -proc:none -cp "$ANDROID_JAR" -d "$work/classes" "$mod/android/PondActivity.java"
else
  javac -source 8 -target 8 -classpath "$ANDROID_JAR" -d "$work/classes" "$mod/android/PondActivity.java"
fi
"$BUILD_TOOLS/d8" --min-api 24 --lib "$ANDROID_JAR" --output "$work/dex" "$work/classes/ru/crystalgames/fishing/newpond/PondActivity.class"
(cd "$work/dex" && "$BUILD_TOOLS/aapt" add "$work/raw.apk" classes.dex)
"$BUILD_TOOLS/zipalign" -f -p 4 "$work/raw.apk" "$work/aligned.apk"
"$BUILD_TOOLS/apksigner" sign --ks "$TEST_KEYSTORE" --ks-key-alias pondtest --ks-pass pass:android --key-pass pass:android --out "$out" "$work/aligned.apk"
"$BUILD_TOOLS/apksigner" verify --verbose "$out"
