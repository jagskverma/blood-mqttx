#!/bin/sh
# The timing lock is already released. Recompute expected data, then
# compare every output byte and retain raw measurements and SHA-256.
set -eu
cd "$(dirname "$0")/.."
tag=$1
case "$tag" in ""|*[!a-z]*) exit 2 ;; esac
node limit/audit.mjs "$tag" "$2" >"evidence/perf/$tag.audit.log" 2>&1
set --
for file in evidence/limit/"$tag"-[12345]-*.json; do
    base=${file##*/}
    set -- "$@" "${base%.json}"
done
.lab/limit/report "$@" >"evidence/perf/$tag.csv"
tail -3 "evidence/perf/$tag.audit.log"
