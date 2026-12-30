#!/bin/sh
# Comparison only. Keep the Apache-2.0 crate in a separate project-local copy.
set -eu
cd "$(dirname "$0")/../.lab/limit"
. ../../limit/cargo-env.sh
export RUSTUP_TOOLCHAIN=1.94.0
cd ../perf
mkdir -p wide
cp -R rs/src rs/Cargo.toml rs/Cargo.lock wide/
cd wide
echo "35ef995345e7ac23aad99a3f906ce0d9833c77cdab27197bdf8c312fb71de8e8  $(echo "$CARGO_HOME"/registry/cache/*/flowsdk-0.8.5.crate)" | shasum -a256 -c -
mkdir -p flowsdk
tar xzf "$CARGO_HOME"/registry/cache/*/flowsdk-0.8.5.crate --strip-components=1 -C flowsdk
file=flowsdk/src/mqtt_client/tokio_async_client/worker.rs
test "$(grep -Fc 'let mut read_buffer = [0; 4096];' "$file")" = 1
sed -i '' 's/let mut read_buffer = \[0; 4096\];/let mut read_buffer = [0; 16384]; \/\/ Local comparison change: match Sounding read size./' "$file"
printf '\n[patch.crates-io]\nflowsdk = { path = "flowsdk" }\n' >>Cargo.toml
sed -i '' '/^name = "flowsdk"$/,/^dependencies = /{ 
/^source = /d
/^checksum = /d
}' Cargo.lock
cargo build --offline --locked --release --target aarch64-apple-darwin
cp "$CARGO_TARGET_DIR/aarch64-apple-darwin/release/mqttx" ../large
