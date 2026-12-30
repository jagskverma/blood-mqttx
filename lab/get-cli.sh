#!/bin/sh
# Keep the comparison releases private. No installation or user config.
set -eu
cd "$(dirname "$0")/.."
mkdir -p .lab/cli/home evidence/headless
export HOME="$PWD/.lab/cli/home"
release() {
  id=$1
  name=$2
  digest=$3
  repo=https://github.com/emqx/MQTTX/releases/download/$id
  target=.lab/cli/$name
  if [ ! -f "$target" ]; then
    curl -fLsS --retry 2 "$repo/$name" -o "$target.part"
    echo "$digest  $target.part" | shasum -a 256 -c -
    mv "$target.part" "$target"
  fi
  echo "$digest  $target" | shasum -a 256 -c -
  if [ ! -s ".lab/cli/$id-LICENSE" ]; then
    curl -fLsS --retry 2 "https://raw.githubusercontent.com/emqx/MQTTX/$id/LICENSE" -o ".lab/cli/$id-LICENSE"
  fi
  chmod u+x "$target"
  "$target" --version
  "$target" sub --help >"evidence/headless/$name-help.txt"
}
release cli-rs-v0.1.0-preview-rs.1 mqttx-cli-rs-macos-arm64 77b468864dd03406569d09ef78b87f67cebaf641202081c03a70671576fa4179
release v1.14.1 mqttx-cli-macos-arm64 0b0c30c3e8e760da47e19e560ca5f93c2b3c2f1c92e916a39009edded7d9a172
