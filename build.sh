#!/bin/sh
set -eu
cd "$(dirname "$0")"
export XDG_CACHE_HOME="${TMPDIR:-/tmp}/sounding-01a2c308-cache"
export BLOOD_CC="${BLOOD_CC:-/Applications/Xcode.app/Contents/Developer/Toolchains/XcodeDefault.xctoolchain/usr/bin/clang}"
if [ ! -x "$BLOOD_CC" ]; then BLOOD_CC="$(xcrun -f clang)"; fi
export PATH="$(dirname "$BLOOD_CC"):$PATH"
mkdir -p "$XDG_CACHE_HOME" .lab Sounding.app/Contents/MacOS Sounding.app/Contents/Resources
cp Info.plist Sounding.app/Contents/
cp vendor/LICENSE Sounding.app/Contents/Resources/MQTT-LICENSE.txt
blood --db .lab/fastdb build sounding.main --release -o Sounding.app/Contents/MacOS/Sounding
if [ "${1:-}" = lab ]; then
 blood --db .lab/fastdb build generator.main --release -o .lab/stream
 for tool in bench report sampler pooled observe headbench headreport; do
   blood --db .lab/fastdb build "$tool.main" --release -o ".lab/$tool"
 done
 blood --db .lab/fastdb build paired.main --release -o .lab/compare
 blood --db .lab/fastdb build verifier.main --release -o .lab/verify
fi
