# Initial desktop comparison

This is the pre-optimization record. [TUNING.md](TUNING.md) covers the current binary, faster observer and uncapped trials. The setup below describes the initial runs. Repeating the commands with the updated harness uses the new timing and memory sampler.

## Million-message result

**Both apps saved every expected message in order.** The two independent [witness files have identical hashes](evidence/witness.sha256). Each contains 1,000,000 publishes, including 100 deliberate payload repeats. Both apps also observed the three expected retained deliveries after reconnect. Missing, unexpected, wrong and out-of-order counts were zero for [Sounding](evidence/scale-1-s-tape.json), [MQTTX insertion order](evidence/scale-1-x-insert.json) and [MQTTX timeline order](evidence/scale-1-x-timeline.json). The same checks passed on all six short runs.

| One staged run per app | MQTTX 1.14.1 | Sounding | Relative result |
| --- | ---: | ---: | ---: |
| Startup, ms | 1,046 | 155 | 6.7484× |
| Active rows/s | 11,913.32 | 11,970.79 | 1.0048× |
| Live lag p50 / p95, ms | 475 / 948 | 39 / 65 | 12.1795× / 14.5846× |
| Isolated display p50 / p95, ms | 2 / 5 | 18 / 63 | 0.1111× / 0.0794× |
| Filter p50 / p95, ms | 39 / 78 | 17 / 34 | 2.2941× / 2.2941× |
| Idle tree RSS, KiB | 697,216 | 108,352 | −84.46% |
| Steady tree RSS, KiB | 862,960 | 133,888 | −84.49% |
| Peak tree RSS, KiB | 950,992 | 139,744 | −85.31% |
| Main + helpers at peak, KiB | 240,160 + 710,832 | 139,744 + 0 | Four Electron helpers vs none |
| Store, bytes | 304,156,672 | 38,889,366 | −87.21% |
| Profile growth, bytes | 311,549,712 | 38,889,334 | −87.52% |

The source paced both apps near its 12,000/s target. The 0.48% rate difference gives little evidence of a capacity advantage. Under sustained traffic, MQTTX's visible tail advanced in bursts consistent with its [1,000 ms buffer](https://github.com/emqx/MQTTX/blob/v1.14.1/src/utils/constant.ts). Sounding refreshed more frequently. The separate isolated-message test favored MQTTX. The long pair has 1,000 live watermarks per app and only eight isolated probes and ten filters. For those latter two p95 values, nearest rank is the maximum. Treat them as small samples.

The active timing totals were 83,939 and 83,536 ms for 999,992 sends after probes. The four stage times were 148, 762, 8,014 and 75,015 ms for MQTTX and 139, 785, 7,556 and 75,056 ms for Sounding. Reconnect through retained display took 1,023–1,028 and 1,018–1,043 ms. External peak RSS for broker, witness and Node driver was 10,352 / 1,968 / 68,667 KiB for MQTTX and 10,320 / 1,968 / 53,242 KiB for Sounding. These independent maxima do not occur at a common sample. Publisher RSS was not sampled. Neither app needs that fixture generator to run.

The [private broker audit](evidence/audit.log) processed 1,000,010 recorded events across four sessions, including four opens and three closes. The driver ended the measurement without a final interactive disconnect. The mailbox received 1,000,005 deliveries. This count includes two reconstructed restores on later reconnects once the first retained snapshot had been observed. The oracle reported zero delivery errors. The 100 repeated source IDs were application repeats with no DUP flag. A separate [packet and virtual-clock fixture](app/tests.blood) exercises a true wire DUP and retained deletion. The scale audit calls the same broker routing function for each recorded timestamp. It does not measure wall-clock playback accuracy at 1000×.

[Trial summary](evidence/match-summary.csv) · [MQTTX raw data](evidence/scale-1-x.json) · [Sounding raw data](evidence/scale-1-s.json) · [Stage log](evidence/bench.log) · [Tests](evidence/tests.txt) · [Linkage](evidence/linkage.txt)

## Reproduce

Use a macOS arm64 desktop session. Keep the windows visible and leave the keyboard and mouse idle during runs. The machine used Blood 0.0.25 (store e480e909), macOS 27.2.1 build 26B131, Apple M5 with 10 CPU cores, 24 GiB unified memory, Node 26.11.1, Xcode, Python 3, sqlite3, Mosquitto 2.0.22 and MQTTX Desktop 1.14.1 arm64. Electron reported 39.2.7 and Chromium 142.0.7444.235. Hardware acceleration stayed enabled.

The [official release](https://github.com/emqx/MQTTX/releases/tag/v1.14.1) ZIP SHA-256 is f8df5eb618455fcdb9cb2c79724883964bc874b707a10986aeff32a003c241d6. The helper checks it before extracting. Each trial uses fresh data and a new listener on 127.0.0.1 port 28873. The desktop debugging endpoint uses loopback port 19234. Use an isolated development machine. Do not run another MQTTX instance during measurement. The database seed is created by a real first launch, then [seed.sql](lab/seed.sql) adds the same profile and subscription as [profiles.json](lab/profiles.json). The first-launch initialization time is excluded for both. No third-party broker or existing profile is needed.

Run the following in mqttx/. Trial directories must be new. Choose new labels on repeats to retain earlier evidence. Measurements and correctness audits are separate.

```sh
./build.sh lab
./lab/setup.sh
uptime
python3 lab/locked.py sh -ec '
 node lab/trial.mjs warmup-x x 12000 3 4 1000 10000
 node lab/trial.mjs warmup-s s 12000 3 4 1000 10000
 .lab/bench repeat short
 .lab/bench million large
'
./lab/audit.sh repeat million
```

[bench.blood](app/bench.blood) selects X/S, S/X, X/S order for the short trials. Each side gets a warm-up. The long pair is one staged stress test. X is MQTTX Desktop, S is Sounding. The original runs its actual main process, renderer, GPU and helpers. No MQTTX CLI or replacement renderer participates. No containers or VMs are used. The original's host resolver blocks external Chromium lookups. All connections use the test addresses. The reference application's unmodified persistence, logging and default buffering remain enabled.

## Stream and correctness

- [stream.blood](app/stream.blood) opens a source connection, constructs PUBLISH frames separately from the app decoder and writes batches of up to 100 at a target 12,000 messages/s. The two logical publisher IDs P0 and P1 share one ordered TCP stream. This is a paced workload. Throughput here includes producer launch and observer lag. It does not establish a saturation ceiling.
- Both clients use ID desk, MQTT 3.1.1, clean session, keepalive 60, one-second retry and a plant/# QoS 1 subscription. Regular deliveries are QoS 0. The first message in every block of 10,000 sets retained plant/state. Even IDs go to plant/blue, odd to plant/gold except the state. Every position ending in 9999 repeats the preceding ID and payload. This is an intentional application duplicate. The MQTT DUP flag is tested independently.
- The first eight messages are individually observed display probes. Subsequent stages end at 1,000, 10,000, 100,000 and 1,000,000 as applicable. Between stages a temporary connection takes over the desk ID. The test checks rejoin and the retained tail before continuing. The short stream therefore has 10,001 expected received rows. The full stream has 1,000,003. The three additional retained payloads are P1-1, P1-1 and P1-90001.
- The independent mosquitto_sub witness stays connected during takeovers. It must see exactly the original sends. The audit compares actual multiplicity by ID, content, topic, QoS, decreasing IDs and adjacent repeats. Broker-cleared live retain flags are distinguished from retained snapshots. A witness confirms broker ingress and forwarding on its own connection. It cannot prove every byte reached another socket. A discrepancy after that point belongs to the subscriber path until separately attributed.
- The SQLite audit checks both rowid insertion order and the upstream createAt,id display sort. Sounding's trace is checked in file order. The private broker is also run against an independent retained-state oracle tracking which source row must reach its subscriber and when. [tests.blood](app/tests.blood) checks step versus virtual time, simultaneous arrivals, wire DUP, topic selection, replacement and retained deletion independently of MQTTX.

## Metrics

- Startup starts before spawning the executable and ends at the visible loaded profile and usable Connect control. MQTTX uses a CDP DOM check. Sounding emits READY after AppKit display. Polling and attaching DevTools add measurement overhead. The comparison includes cached starts and real profile loading.
- RSS samples use ps every 200 ms and recursively sum current children. Each raw rss tuple contains elapsed ms, phase, root KiB, helper KiB, helper count, broker KiB, witness KiB and external Node driver KiB. Peak is the largest sampled sum. The two components refer to that same sample. Idle and steady are within-phase medians before traffic and after filtering. RSS can double-count shared pages and miss short spikes. Broker, publisher, harness and witness are external test infrastructure. Electron browser components are included.
- Installed bytes sum regular files inside the application bundle. Growth uses the private profile directory immediately before traffic to the end of the steady phase. Store size is the final session.st or MQTTX.db, including initial schema. Logs and caches affect growth. File sizes are logical bytes. Code signatures, platform assets and Electron's wider feature set contribute to installed size.
- Display probes run from the publisher's successful socket write to seeing the matching tail text. Live lag is the first sampled visible tail at or beyond each 1,000-message watermark minus send time. It includes batching and observation delay. The adapter polls at 50 ms during streaming and 16 ms for individual probes and filters. Filter trials alternate plant/gold and plant/blue after the stream. Each starts before setting the native input or the original search form and ends once the new topic appears in the last rendered row. Sounding's test input uses a private file. The baseline uses CDP. These timings measure UI content availability. Physical scanout was not measured.
- The clients offer different views. Sounding draws 12 compact event rows and MQTTX maintains up to 40 message cards, with fewer visible at once. The same last-row content and saved messages are verified. Neither client is required to paint every individual message. Saved row loss is separate from display sampling. Stage duration runs through observing the stage tail, not the completion of every asynchronous disk write. The adapter waits separately for persistence and records the database count.
- Percentiles use the nearest rank. Raw JSON includes probes, filter times, original send and visible watermark times, reconnect evidence, sampled RSS, stage boundaries and load averages. Machine load can vary even when the cooperative comparison lock is held.

## Three alternating pairs of 10,000 sends

These are the medians of the three trials per app for startup, throughput, memory and storage. Latency percentiles pool the 24 isolated probes, 30 filters and 30 live watermarks per app. Speed factors divide MQTTX time by Sounding time or Sounding throughput by MQTTX throughput. Values below 1 indicate a loss. A rate limited by the publisher is not a capacity result.

| Metric | MQTTX | Sounding | Relative result |
| --- | ---: | ---: | ---: |
| Startup, ms | 1,042 | 170 | 6.1294× |
| Active rows/s | 10,290.42 | 10,956.14 | 1.0647× |
| Isolated display p50 / p95, ms | 2 / 3 | 17 / 40 | 0.1176× / 0.0750× |
| Live lag p50 / p95, ms | 50 / 90 | 37 / 61 | 1.3514× / 1.4754× |
| Filter p50 / p95, ms | 21 / 116 | 17 / 35 | 1.2353× / 3.3143× |
| Idle tree RSS, KiB | 679,584 | 108,048 | −84.10% |
| Steady tree RSS, KiB | 898,064 | 124,672 | −86.12% |
| Peak tree RSS, KiB | 933,232 | 125,360 | −86.57% |
| Store, bytes | 3,178,496 | 369,045 | −88.39% |
| Profile growth, bytes | 5,195,355 | 369,013 | −92.90% |
| Installed bundle, bytes | 362,510,557 | 437,109 | −99.8794% |

Startup ranges were 1,039–1,044 ms and 153–181 ms. Active rates ranged from 10,269–10,885 and 10,574–10,980 rows/s. Peak RSS ranges were 898,176–944,480 and 125,312–125,744 KiB. Small latency differences are sensitive to where the 16 ms polling interval falls. For example Electron's DOM often contained a probe on the first read, while the native app needed the next poll.

The initial Node recursive directory walk traversed framework symlinks. The warm-up and first MQTTX short trial overcounted installed bytes. Their [raw fields](evidence/match-1-x.json) are retained. I replaced the traversal with explicit directory checks and verified both installed bundle sizes independently using os.walk. See the [platform inventory](evidence/platform.txt). The test profiles had no framework symlink directories.

## Optimization history

The original trace view fetched every unfiltered row twice, wrote unchanged AppKit labels each frame and restarted sparse searches on any new arrival. That design could prevent an older match from being reached under sustained traffic. The release reads unfiltered rows once, reuses unchanged labels, merges new matches and continues the previous scan. A separate render of the subscriber's latest routed value and a two-click clear control were added during this revision. A second functional trial confirmed the revised window still displayed both stage endpoints and persisted all IDs.

The [initial pilot](evidence/pilot-s.json) and [revised warm-up](evidence/warm-s.json) both took 946 ms of active time for 9,997 measured sends. Sampled peak RSS went from 124,064 to 125,824 KiB. These single runs do not demonstrate a speedup. The filter progress fix is the reason to keep the change. The faster initial isolated-message response in MQTTX remains a measured disadvantage for Sounding.

## Build and test audit

The [release build](evidence/build.txt) was repeated after measurement. The product and all four benchmark executables matched [the recorded SHA-256 values](evidence/binaries.sha256). The [standard suite](evidence/tests.txt) passed 27 tests. All [five workbench tests](evidence/app-release.txt) also passed with release compilation. A [release-only whole-workspace attempt](evidence/tests-release.txt) ran 25 tests successfully and refused two vendored fuzz cases because Blood requires the VM for their tape and search operations. Both ran in the standard suite. The public app bundle contains its executable, Info.plist and the MIT notice. The benchmark entries have separate main functions and separate executables.
