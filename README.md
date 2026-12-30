# Sounding

A native MQTT 3.1.1 workbench for Apple silicon. See the [desktop latency, memory and uncapped throughput results](TUNING.md). Open the built Sounding.app or run the following from mqttx/ on macOS with Blood 0.0.25 and Xcode.

```sh
./build.sh
open ./Sounding.app
```

For an isolated session, select a private data directory before launching the executable.

```sh
SOUNDING_HOME="$(mktemp -d)" ./Sounding.app/Contents/MacOS/Sounding
```

The app starts disconnected. It uses anonymous plaintext TCP. Use a trusted test network. The default broker address is 127.0.0.1 on port 1883. Sounding does not install or start a live broker. A test broker is available after the optional lab setup.

```sh
./lab/setup.sh broker
.lab/mosquitto-2.0.22/src/mosquitto -c lab/broker.conf
```

Use port 28873 for that broker. Stop it before running comparison trials.

## Headless subscriber

Build the Apple silicon subscriber from source with the commands below. The [latest performance study](PERFORMANCE.md) separates the Rust task queue and JSON costs, measures encoding and file writes independently and compares the previous and optimized Blood builds on the same MQTT inputs.

[Subscriber capacity](CAPACITY.md) measures uncapped throughput, isolates the publisher and broker, tests the Rust output path and replays 77,428 archived HSL tram messages. The [first headless comparison](HEADLESS.md) uses a synthetic stream for the official Node and Rust CLIs and the desktop capture comparison.

To run Sounding without AppKit, use the standalone subscriber. These examples assume a local broker on port 1883.

```sh
./build-cli.sh test
./sounding-sub 127.0.0.1 1883 'plant/#' 1 monitor
./sounding-sub 127.0.0.1 1883 'plant/#' 1 recorder --trace ./session.st
```

Run one command at a time. Press Ctrl+C to stop it. The arguments are host, port, one subscription filter, optional QoS (default 0), optional client ID (default sounding-sub), and optional --trace FILE. Specify the QoS and ID when using --trace. Use IPv4 or localhost, anonymous plaintext MQTT 3.1.1. It reconnects after link loss. Status goes to stderr. The default stdout stream contains consecutive pretty-printed JSON objects with topics, packet metadata, text and the full payload byte array. Non-UTF-8 payloads have null text. Output redirection to a regular file can grow without bound.

Trace mode instead appends the same bounded binary history as the desktop. To inspect it, stop the subscriber and set SOUNDING_HOME to the absolute directory containing session.st when launching the desktop executable. Never share a trace between active processes. A forced stop can leave a partial final frame. The CLI currently covers subscription and capture. Use the desktop for publishing, interactive filtering, profiles and isolated replay.

## Use

1. Enter a profile name, IPv4 address or localhost, port and unique client ID. Save updates the named profile. Save a new name to add a profile. Next cycles saved profiles while disconnected.
2. Choose QoS, enter a filter such as plant/# and click Subscribe. Use Remove for the exact filter. Save persists the current list, QoS and retry setting. Connect automatically subscribes. A dropped connection retries every second when retry is enabled. Reconnecting starts a clean session.
3. Enter a topic and UTF-8 payload. Choose QoS and retain, then Publish. An empty retained publish clears retained state on the broker. The QoS button also sets the request for future subscriptions. Click Subscribe again to change an active subscription.
4. Filter by a case-sensitive substring in the topic or payload. Older and Newer move through the trace. Live tail resumes following new rows. Select a row for its ID, flags, exact byte count and payload preview. R means retained and D means DUP. Invalid UTF-8 appears as hex. Times are elapsed milliseconds.
5. Disconnect, set the replay topic filter, then Reset. Step consumes one recorded event. Play uses the virtual clock. Click the speed button to cycle through 1×, 4×, 32× and 1000×. The timeline shows the original events. The lower panel reports the private subscriber's latest delivery and counters. A filter limits routing. Connection events still apply. Replay has no output socket.

By default profiles.json and session.st live under ~/Library/Application Support/Sounding. These files may contain sensitive plaintext data. One process holds the trace lock. Sessions append, with downtime between app launches omitted. The app stops capture at 128 MiB or 1,200,000 events, whichever comes first. It reports skipped events instead of overwriting earlier evidence. Close the app to copy a trace. To start over, disconnect and stop replay, then click Clear trace and confirm within four seconds. This erases the trace. A partial or invalid frame blocks further appends. Power-loss durability is limited to ordinary buffered file writes. Disk space, simultaneous writers and unexpected termination can affect the final frame.

## Scope against MQTTX Desktop 1.14.1

| Journey | Sounding |
| --- | --- |
| Connect, disconnect, retry | One active broker, IPv4 or localhost, clean MQTT 3.1.1 session, fixed retry. No DNS, IPv6, credentials, TLS, WS, MQTT 5 or parallel tabs. |
| Profiles | Local named profiles and subscription lists. No folders, import, cloud sync or deletion UI. |
| Subscribe and publish | Wildcards, removal, QoS 0/1/2, retained writes, acknowledgement state. No per-filter saved QoS, persistent in-flight state, wills, batch or scheduled sends. |
| Inspect | 12 visible event rows, payload and topic substring filter, packet detail, selectable text. No JSON tree, scripting, regex, charts or binary editor. Very long strings are clipped in the fixed-size window. |
| History | Shared bounded binary trace, event offsets, reopen and explicit clear. No database migrations, trace import or per-profile separation. The live timeline stops advancing when the trace fills. |
| Replay | Private disposable application-level broker, time controls, retained state, reconnects and duplicates. This is evaluated separately from upstream. |

## Verification

```sh
export XDG_CACHE_HOME="${TMPDIR:-/tmp}/sounding-01a2c308-cache"
BLOOD_NO_VERDICT_CACHE=1 blood --db .lab/fastdb test
```

Read [the optimization report and current reproduction instructions](TUNING.md), [the original comparison](BENCHMARK.md) and [license review, replay semantics and implementation exceptions](DECISIONS.md).

The standard suite includes two upstream fuzz cases that need the Blood VM. For the nine app and observer tests use `blood --db .lab/fastdb test app --release`. The [current hashes](evidence/headless/hashes.sha256) identify the executables used in the headless comparison.

The public benchmark logs use generic local paths and host names. The timing and memory samples are unchanged.
