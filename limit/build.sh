#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
export PATH="/Applications/Xcode.app/Contents/Developer/Toolchains/XcodeDefault.xctoolchain/usr/bin:$PATH"
export XDG_CACHE_HOME="${TMPDIR:-/tmp}/sounding-01a2c308-cache"
export BLOOD_CC="${BLOOD_CC:-$(command -v clang)}"
d=.lab/limit/lab-build
mkdir -p "$d/app" "$d/vendor" evidence/limit
cp limit/*.blood app/platform.blood headless/package.blood "$d/app/"
cp vendor/*.blood vendor/LICENSE "$d/vendor/"
cp workspace.blood "$d/"
(cd "$d" && blood --db db build sounding.main --release -o ../feed)
(cd "$d" && blood --db db build sweep.main --release -o ../series)
(cd "$d" && blood --db db build compare.main --release -o ../check)
(cd "$d" && blood --db db build limits.main --release -o ../report)
(cd "$d" && blood --db db build timebase.main --release -o ../timebase)
(cd "$d" && blood --db db build follow.main --release -o ../follow)
# Invert the Rust buffering experiment on a separate copy of the Blood CLI.
d=.lab/limit/unbatched
mkdir -p "$d"
cp -R app headless vendor workspace.blood build-cli.sh "$d/"
sed -i '' 's/t.scratch.len()>=65536/t.scratch.len()>=1/' "$d/headless/sub.blood"
(cd "$d" && ./build-cli.sh)
