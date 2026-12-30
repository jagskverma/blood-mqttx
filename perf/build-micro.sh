#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
export PATH="/Applications/Xcode.app/Contents/Developer/Toolchains/XcodeDefault.xctoolchain/usr/bin:$PATH"
export XDG_CACHE_HOME="${TMPDIR:-/tmp}/sounding-01a2c308-cache"
export BLOOD_CC="${BLOOD_CC:-$(command -v clang)}"
label=$1
src=${2:-.}
d=.lab/perf/micro-$label
mkdir -p "$d/app" "$d/vendor" evidence/perf
cp app/platform.blood app/live.blood app/tape.blood "$src"/headless/package.blood perf/bench.blood "$d/app/"
cp vendor/*.blood vendor/LICENSE "$d/vendor/"
cp workspace.blood "$d/"
# Extract the original decimal loop for a separate measurement.
if grep -q '^fn octets(' "$src/headless/sub.blood"; then
 cp "$src/headless/sub.blood" "$d/app/"
else
 awk '/^ for i in 0\.\.r.body.len/ {inside=1;print " octets(mut b,r.body)"}
      /^ if !r.body.is_empty/ {inside=0}
      inside {gsub("r.body","body"); oct=oct $0 "\n";next}
      {print}
      END {print "fn octets(mut b:std.bytes.Bytes,body:[u8]) {\n" oct "}"}' "$src/headless/sub.blood" > "$d/app/sub.blood"
fi
sed -i '' '/^pub fn main()/,/^}/d' "$d/app/sub.blood"
(cd "$d" && blood --db db build sounding.main --release -o "../$label-micro")
if [ "$label" = old ]; then
 cp perf/io.blood "$d/app/bench.blood"
 (cd "$d" && blood --db db build sounding.main --release -o ../io)
fi
