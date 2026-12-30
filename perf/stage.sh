#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
export PATH="/Applications/Xcode.app/Contents/Developer/Toolchains/XcodeDefault.xctoolchain/usr/bin:$PATH"
export XDG_CACHE_HOME="${TMPDIR:-/tmp}/sounding-01a2c308-cache"
export BLOOD_CC="${BLOOD_CC:-$(command -v clang)}"
d=.lab/perf
mkdir -p "$d/plain" "$d/driver/app" "$d/driver/vendor" evidence/perf
cp -R "$d"/old/headless app vendor workspace.blood build-cli.sh "$d/plain/"
sed -i '' 's/jsonPacket(mut t.scratch,r)/t.scratch.push_str(r.topic); t.scratch.push_byte(124); t.scratch.push_bytes(r.body); t.scratch.push_byte(10)/' "$d/plain/headless/sub.blood"
(cd "$d/plain" && ./build-cli.sh)
cp workspace.blood "$d/driver/"
cp headless/package.blood perf/gap.blood "$d/driver/app/"
cp vendor/*.blood vendor/LICENSE "$d/driver/vendor/"
(cd "$d/driver" && blood --db db build gap.main --release -o ../gap)
cp perf/match.blood "$d/driver/app/"
(cd "$d/driver" && blood --db db build matched.main --release -o ../match)
cp perf/read.blood "$d/driver/app/"
(cd "$d/driver" && blood --db db build reads.main --release -o ../read)
mkdir -p "$d/big"
cp -R headless app vendor workspace.blood build-cli.sh "$d/big/"
sed -i '' 's/t.scratch.len()>=65536/t.scratch.len()>=262144/' "$d/big/headless/sub.blood"
(cd "$d/big" && ./build-cli.sh)
cp perf/stages.blood "$d/driver/app/"
(cd "$d/driver" && blood --db db build stages.main --release -o ../stages)
