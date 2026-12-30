#!/bin/sh
# Build the shared MQTT, socket and tape files with a libSystem-only root.
set -eu
cd "$(dirname "$0")"
export XDG_CACHE_HOME="${TMPDIR:-/tmp}/sounding-01a2c308-cache"
export BLOOD_CC="${BLOOD_CC:-/Applications/Xcode.app/Contents/Developer/Toolchains/XcodeDefault.xctoolchain/usr/bin/clang}"
if [ ! -x "$BLOOD_CC" ]; then BLOOD_CC="$(xcrun -f clang)"; fi
export PATH="$(dirname "$BLOOD_CC"):$PATH"
dest="$PWD"
work=.lab/sub-build
mkdir -p "$work/app" "$work/vendor" "$XDG_CACHE_HOME"
cp app/platform.blood app/live.blood app/tape.blood headless/*.blood "$work/app/"
cp vendor/*.blood vendor/LICENSE "$work/vendor/"
cp workspace.blood "$work/"
cd "$work"
blood --db db build sounding.main --release -o "$dest/sounding-sub"
if [ "${1:-}" = test ]; then
 BLOOD_NO_VERDICT_CACHE=1 blood --db db test app --release
fi
