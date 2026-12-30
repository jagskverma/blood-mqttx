#!/bin/sh
# From mqttx/, on macOS arm64. Creates only private comparison resources.
set -eu
mkdir -p .lab
cd .lab
if [ "${1:-}" != broker ]; then
  if ! test -e orig.zip; then
    curl -fLsS https://github.com/emqx/MQTTX/releases/download/v1.14.1/MQTTX-1.14.1-arm64-mac.zip -o orig.zip
  fi
  echo 'f8df5eb618455fcdb9cb2c79724883964bc874b707a10986aeff32a003c241d6  orig.zip' | shasum -a 256 -c -
  if ! test -e orig; then ditto -x -k orig.zip orig; fi
fi
if ! test -e mosq.tgz; then curl -fLsS https://mosquitto.org/files/source/mosquitto-2.0.22.tar.gz -o mosq.tgz; fi
echo '2f752589ef7db40260b633fbdb536e9a04b446a315138d64a7ff3c14e2de6b68  mosq.tgz' | shasum -a 256 -c -
if ! test -d mosquitto-2.0.22; then tar xzf mosq.tgz; fi
for part in src lib client; do
  make -j3 -C mosquitto-2.0.22/$part WITH_TLS=no WITH_SRV=no WITH_CJSON=no WITH_DOCS=no WITH_WEBSOCKETS=no WITH_BUNDLED_DEPS=yes WITH_STATIC_LIBRARIES=yes WITH_SHARED_LIBRARIES=no WITH_STATIC_CLIENT_LIBS=yes
done
if [ "${1:-}" = broker ]; then exit 0; fi
if test ! -d MQTTX-seed; then
  init=$(mktemp -d "$PWD/MQTTX-XXXXXX")
  HOME="$init" orig/MQTTX.app/Contents/MacOS/MQTTX --user-data-dir="$init" --host-resolver-rules="MAP * ~NOTFOUND, EXCLUDE localhost" >"$init/first.log" 2>&1 &
  pid=$!
  trap 'kill -TERM "$pid" 2>/dev/null || true' EXIT
  for i in $(seq 1 60); do
    if test -s "$init/config.json" && test -s "$init/MQTTX.db" && sqlite3 -readonly "$init/MQTTX.db" 'select * from SubscriptionEntity limit 1' >/dev/null 2>&1; then break; fi
    sleep 1
  done
  sleep 2
  kill -TERM "$pid"
  wait "$pid" || true
  trap - EXIT
  test -s "$init/MQTTX.db"
  mkdir "$init/seed"
  cp "$init/config.json" "$init/MQTTX.db" "$init/seed/"
  sqlite3 "$init/seed/MQTTX.db" <../lab/seed.sql
  mv "$init/seed" MQTTX-seed
fi
