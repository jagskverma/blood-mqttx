#!/bin/sh
# Independent post-run analysis. Execute after the listeners and apps exit.
set -eu
short=${1:-match}
big=${2:-scale}
.lab/bench "$short" audit
.lab/bench "$big" audit-large
.lab/report "$short-1-x" "$short-1-s" "$short-2-s" "$short-2-x" "$short-3-x" "$short-3-s" "$big-1-x" "$big-1-s" >"evidence/$short-summary.csv"
for pair in "$short-1" "$short-2" "$short-3" "$big-1"; do
 for suffix in s x; do
  trial=$pair-$suffix
  cp ".lab/$trial/broker.log" "evidence/$trial-broker.log"
  shasum -a 256 ".lab/$trial/witness"
 done
 cmp ".lab/$pair-s/witness" ".lab/$pair-x/witness"
done
