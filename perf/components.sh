#!/bin/sh
# Run from the project directory. Keep correctness checks outside the lock.
set -eu
for name in pre io direct scan pairs; do test ! -e ".lab/perf/$name.json"; done
python3 lab/locked.py .lab/perf/old-micro old >.lab/perf/pre.json 2>evidence/perf/pre.log
python3 lab/locked.py .lab/perf/io >.lab/perf/io.json 2>evidence/perf/io.csv
for tag in direct scan pairs; do
  python3 lab/locked.py .lab/perf/$tag-micro "$tag" >.lab/perf/$tag.json 2>evidence/perf/$tag.log
done
node perf/check-files.mjs pre io direct scan pairs
