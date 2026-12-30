#!/bin/sh
# Start with a fresh ./limit/setup.sh. Use private copies for all controls.
set -eu
cd "$(dirname "$0")/.."
mkdir -p .lab/perf evidence/perf
for variant in old direct pairs; do
    d=.lab/perf/$variant
    mkdir -p "$d"
    cp -R headless app vendor workspace.blood build-cli.sh "$d/"
    name=$variant
    if [ "$name" = old ]; then name=before; fi
    (cd "$d" && patch -s -p0 <"../../../perf/$name.patch")
done
(cd .lab/perf/old && ./build-cli.sh test)
./perf/stage.sh
./perf/instrument.sh
./perf/build-micro.sh old .lab/perf/old
./perf/build-micro.sh direct .lab/perf/direct
./perf/build-micro.sh scan
./perf/build-micro.sh pairs .lab/perf/pairs
(
 cd .lab/limit
 . ../../limit/cargo-env.sh
 export RUSTUP_TOOLCHAIN=1.94.0
 mkdir -p ../perf/rs
 cp -R cli-rs/src cli-rs/Cargo.toml cli-rs/Cargo.lock ../perf/rs/
 cd ../perf/rs
 patch -s -p0 <../../../perf/probe.patch
 cargo build --offline --locked --release --target aarch64-apple-darwin
 cp "$CARGO_TARGET_DIR/aarch64-apple-darwin/release/mqttx" ../probe
)
