#!/bin/sh
# Correctness and reports run outside the shared benchmark lock.
set -eu
cd "$(dirname "$0")/.."
tag=${1:-cap}
case "$tag" in ""|*[!a-z]*) exit 2 ;; esac
node limit/audit.mjs "$tag" >"evidence/limit/$tag.audit.log" 2>&1
set --
for file in evidence/limit/"$tag"-[123]-*.json; do
    base=${file##*/}
    set -- "$@" "${base%.json}"
done
if [ -f "evidence/limit/$tag-1-extended.json" ]; then test "$#" = 12; else test "$#" = 66; fi
.lab/limit/report "$@" >"evidence/limit/$tag.csv"
