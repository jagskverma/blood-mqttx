#!/bin/sh
# Post-processing only. No lock or broker required.
set -eu
label=${1:?series name}
mode=${2:?short, quiet, large, or burst}
case "$mode" in
  short|quiet|burst) count=3 ;;
  large) count=1 ;;
  *) exit 2 ;;
esac
.lab/bench "$label" "audit-$mode" >"evidence/$label.audit.out" 2>"evidence/$label.audit.log"
set --
for n in $(seq 1 "$count"); do
  pair="$label-$n"
  for side in x s; do
    name="$pair-$side"
    cp ".lab/$name/broker.log" "evidence/$name-broker.log"
    shasum -a 256 ".lab/$name/witness"
    set -- "$@" "$name"
  done
  if ! cmp ".lab/$pair-x/witness" ".lab/$pair-s/witness"; then
    echo "Different witness streams for $pair" >&2
    exit 1
  fi
done >"evidence/$label.witness.sha256"
.lab/report "$@" >"evidence/$label.csv"
