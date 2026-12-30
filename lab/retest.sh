#!/bin/sh
# Run inside locked.py from mqttx/. Each label needs a fresh trial directory.
set -eu
uptime
node lab/trial.mjs hot-x x 12000 4 4 1000 10000
node lab/trial.mjs hot-s s 12000 4 4 1000 10000
.lab/bench tuned short
GAP=80 .lab/bench isolated quiet
.lab/bench paced large
.lab/bench uncapped burst
