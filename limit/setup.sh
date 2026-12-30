#!/bin/sh
# Run from a clean copy. All compiler, package, data and build outputs
# stay under this project's ignored .lab/ tree.
set -eu
cd "$(dirname "$0")/.."
mkdir -p .lab/limit evidence/limit
./build-cli.sh test
./build.sh lab
./lab/setup.sh broker
./lab/get-cli.sh
./limit/build.sh
.lab/headbench fixture
(
 cd .lab/limit
 . ../../limit/cargo-env.sh
 fetch() {
   if [ ! -s "$1" ]; then curl -fLsS --retry 2 "$2" -o "$1"; fi
   echo "$3  $1" | shasum -a256 -c -
 }
 fetch rustup-init https://static.rust-lang.org/rustup/archive/1.29.4/aarch64-apple-darwin/rustup-init 217d1f3386b158fa54c14e234bf59b060abfb955d511e2603e94ace0467796f8
 chmod u+x rustup-init
 if [ ! -x "$CARGO_HOME/bin/cargo" ]; then ./rustup-init -y --no-modify-path --profile minimal --default-toolchain 1.94.0; fi
 export RUSTUP_TOOLCHAIN=1.94.0
 fetch source.tgz https://codeload.github.com/emqx/MQTTX/tar.gz/refs/tags/cli-rs-v0.1.0-preview-rs.1 ee81e698d3c850c7e27c04d42dc536f3f1ee505f66f7d118cb1e1e008946e0ae
 tar xzf source.tgz --strip-components=1 --include '*/cli-rs/*' --include '*/LICENSE'
 (
   cd cli-rs
   cargo build --locked --release --target aarch64-apple-darwin
   cp ../target/aarch64-apple-darwin/release/mqttx ../rebuilt
   patch -p0 <../../../limit/diagnostic.patch
   cargo build --offline --locked --release --target aarch64-apple-darwin
   cp ../target/aarch64-apple-darwin/release/mqttx ../diagnostic
 )
 cp ../../limit/data/2015_20261006_other_messages.txt.gz hsl.gz
 echo 'a16f10c8b171d076c3f1545c7eb71f67aa58e81fd7e4c777629bca8e8700db45  hsl.gz' | shasum -a256 -c -
 gzip -dc hsl.gz > hsl.txt
)
node limit/data.mjs
