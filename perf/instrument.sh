#!/bin/sh
# Add wall-clock counters to two private copies. No timer calls in either
# release. Only used on the full HSL stream. All output goes to normal files.
set -eu
cd "$(dirname "$0")/.."
for side in old new; do
  src=.
  if [ "$side" = old ]; then src=.lab/perf/old; fi
  d=.lab/perf/${side}meter
  mkdir -p "$d"
  cp -R "$src/headless" app vendor workspace.blood build-cli.sh "$d/"
  sed -i '' '/^struct Tape {/a\
 packets:u64=0, jsonTime:u64=0, writeTime:u64=0, writes:u64=0, reported:bool=false,
' "$d/app/tape.blood"
  awk '/^ jsonPacket\(mut t.scratch/ {
            print " let tick=Mac.now(6)"; print
            print " t.jsonTime+=Mac.now(6)-tick; t.packets+=1"; next }
       /let n=Mac.write\(1,/ {
            print "    let begin=Mac.now(6)"; print
            print "    t.writeTime+=Mac.now(6)-begin; t.writes+=1"; next }
       /^ t.scratch.clear\(\)/ {
            print " if t.packets==77428 && !t.reported {"
            print "    t.reported=true"
            print "    let data=std.bytes.of_str(\"STAGES ${t.jsonTime} ${t.writeTime} ${t.writes}\\n\")"
            print "    let _=Mac.write(2,data)"
            print " }" }
       {print}' "$src/headless/sub.blood" >"$d/headless/sub.blood"
  (cd "$d" && ./build-cli.sh)
done
