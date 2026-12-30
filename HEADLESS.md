# Headless MQTT comparison

This study used the previous subscriber. See [the latest JSON performance results](PERFORMANCE.md) for the optimized release and instructions for rebuilding the earlier version.

The stream in this study is synthetic. See [Subscriber capacity](CAPACITY.md) for the broker and publisher controls, Rust diagnostics, longer runs and a second workload with real MQTT topics and payloads from Helsinki trams.

**The window dominates Sounding's memory use. The throughput effect is less clear.** With the same binary trace and one million publishes, removing the window reduced median peak RSS from 114.44 to 2.42 MiB. Median throughput rose by 6.51%, while the producer's median sending time also fell by 6.17%. The experiment gives no clean estimate of a rendering-only throughput penalty.

For a headless comparison we ran both official MQTTX subscribers. [Stable MQTTX CLI 1.14.1](https://github.com/emqx/MQTTX/releases/tag/v1.14.1) bundles Node. [The Rust preview](https://github.com/emqx/MQTTX/releases/tag/cli-rs-v0.1.0-preview-rs.1) provides a second, much smaller baseline. Neither is the Electron desktop with its window hidden.

[All 35 runs passed](evidence/headless/verification.log), including the warm-ups. Each of the nine million-message JSON files matched its expected serialization byte for byte. The six million-message captures and every independent witness had zero missing, unexpected, wrong or out-of-order messages. The expected 100 repeated IDs per million were preserved. Replay matched the oracle. See the [file digests](evidence/headless/outputs.sha256), [execution log](evidence/headless/series.log) and [example trace audit](evidence/headless/sub-burst-2-window-tape.json).

## Headless CLI throughput

Three rotated runs per client. Each used one million uncapped publishes with the same subscriber settings, independent witness and complete JSON output to a regular file. Rates include the broker, producer, serialization and file writes. These are finite burst results. They do not establish steady-state limits or general language performance.

| JSON stream | Stable MQTTX | Rust preview | Sounding |
| --- | ---: | ---: | ---: |
| Median messages/s | 179,691 | 113,642 | **258,677** |
| Slowest to fastest, messages/s | 159,979–189,182 | 107,003–144,932 | 231,875–281,748 |
| Median completion, s | 5.565 | 8.800 | 3.866 |
| Launch to subscription, ms | 88 | 5 | 2 |
| Burst lag p50 / p95, ms | 1,512 / 2,356 | 3,141 / 5,669 | 162 / 364 |
| Idle tree RSS, KiB | 108,688 | 7,984 | 1,952 |
| Steady tree RSS, KiB | 235,344 | 8,272 | 2,560 |
| Peak tree RSS, KiB | 235,344 | 8,272 | 2,560 |
| Idle physical footprint, KiB | 79,113 | 2,816 | 1,168 |
| Steady physical footprint, KiB | 216,137 | 3,104 | 1,792 |
| OS peak physical footprint, KiB | 216,137 | 3,104 | 1,792 |
| Installed executable, bytes | 76,362,976 | 2,477,104 | 269,097 |
| Output growth, bytes | 369,555,848 | 369,555,848 | 369,555,848 |

[The raw summary](evidence/headless/report.csv) uses trial medians for times, memory and sizes, and pooled nearest ranks over 3,000 burst observations per client. Greater speed ratios favor Sounding. Reductions compare Sounding against the specified client.

| Sounding relative to | Throughput | Burst p50 / p95 speed | Peak RSS | Peak physical | Installed bytes | Output bytes |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Stable | 1.4396× | 9.3214× / 6.4755× | −98.91% | −99.17% | −99.65% | 0.00% |
| Rust | 2.2762× | 19.3607× / 15.5808× | −69.05% | −42.27% | −89.14% | 0.00% |

The default client showed much higher memory use than the preview. Rust had the smallest measured quiet p95, but its burst stream finished well after the sender. Median producer times were 3.558 s for stable, 3.660 s for Rust and 3.495 s for Sounding. The broker's median peak RSS was 40,192 / 63,072 / 10,288 KiB respectively. Its largest sampled peak across these runs was 115,248 KiB with Rust. This is consistent with delayed subscriber draining. We did not profile the internals of the other two clients or isolate which serialization and write operations account for their delays. No client helpers appeared in the samples. External witness and coordinator maxima were 1,984 and 50,272 KiB.

## Is the desktop UI a bottleneck?

This separate test writes **identical kinds of data** through the same native trace writer. Timestamps naturally vary. Comparing JSON against the trace would change the amount of output by nearly a factor of ten. Both native variants kept all 1,000,000 publishes and one session-open record, totaling 38,889,038 bytes. No interactive filtering or playback was active. The desktop used its saved profile with a visible live tail. The CLI used the same connection options and no AppKit.

| Binary trace | Sounding window | Sounding CLI | CLI ratio or change |
| --- | ---: | ---: | ---: |
| Median messages/s | 244,493 | 260,401 | 1.0651× |
| Slowest to fastest, messages/s | 224,708–256,459 | 255,625–270,485 | |
| Launch to subscription, ms | 200 | 2 | 100× |
| Lag p50 / p95, ms | 227 / 420 | 163 / 322 | 1.3915× / 1.3030× |
| Idle tree RSS, KiB | 99,184 | 1,952 | −98.03% |
| Steady tree RSS, KiB | 116,640 | 2,480 | −97.87% |
| Peak tree RSS, KiB | 117,184 | 2,480 | −97.88% |
| Idle physical footprint, KiB | 26,128 | 1,168 | −95.53% |
| Steady physical footprint, KiB | 48,192 | 1,712 | −96.45% |
| Sampled peak physical footprint, KiB | 49,696 | 1,712 | −96.56% |
| OS peak physical footprint, KiB | 50,576 | 1,712 | −96.61% |
| Installed bytes | 437,205 | 269,097 | −38.45% |

The median publisher time changed from 3.796 s to 3.562 s, close to the difference between completion times of 4.090 and 3.840 s. This includes broker backpressure and scheduling. The third pair also saw a higher one-minute load average of 8.36–8.57 on ten cores, compared with 3.85–4.68 in the first two pairs. The decrease in memory held in all pairs. The process RSS is not a direct estimate of private RAM saved. The separate physical footprint fell from 49.39 to 1.67 MiB at its OS-recorded maximum.

## Quiet messages

The [pooled samples](evidence/headless/report.csv) cover 96 isolated messages per case. Each has three trials of 32. File latency is time after publisher write until the complete record becomes visible to a separate reader. It is independent of terminal drawing, the UI thread's last-row notification and physical display scanout.

| Output and client | p50, ms | p95, ms | Subscribed, ms | Connected idle RSS, KiB | Steady physical, KiB |
| --- | ---: | ---: | ---: | ---: | ---: |
| JSON · stable MQTTX | 0.269 | 1.894 | 112 | 108,640 | 79,161 |
| JSON · MQTTX Rust | 0.186 | 0.274 | 3 | 8,000 | 2,864 |
| JSON · Sounding | 0.183 | 0.313 | 2 | 1,968 | 1,200 |
| Trace · Sounding window | 0.199 | 0.379 | 211 | 96,544 | 38,128 |
| Trace · Sounding headless | 0.172 | 0.263 | 2 | 1,952 | 1,184 |

For isolated JSON p95 the ratio of stable MQTTX to Sounding was 6.0511×. The ratio of Rust to Sounding was 0.8754×. The latter difference is only 39 µs, smaller than the nominal observer interval. Individual outliers affect the tails. The raw [first stable run](evidence/headless/sub-quiet-1-stable.json) includes a 16.076 ms observation. Startup is a median across these three trials and has millisecond granularity. The 1 ms difference between the two smaller clients is close to that resolution.

## Build and use

The [standalone subscriber](headless/sub.blood) builds with `./build-cli.sh test`. The [README](README.md#headless-subscriber) covers syntax and trace inspection. The command below prints the same information as the clean CLI workload for a local broker on port 1883.

```sh
./sounding-sub 127.0.0.1 1883 'plant/#' 1 monitor
```

The headless scope is subscription, reconnection and JSON or native trace output. MQTTX CLI also supports other operations including publishing, load generation and TLS. Sounding's publisher, filters and replay remain in the desktop. A separate [forced reconnect](evidence/headless/rejoin.log) captured a retained snapshot and a quoted QoS 1 payload in [the output](evidence/headless/rejoin.jsons). Three [subscriber tests](evidence/headless/cli-test.log), [31 workspace tests](evidence/headless/regression.log) and [nine release tests](evidence/headless/release.log) passed. A [fresh build](evidence/headless/rebuild.log) reproduced the executable hashes. The [subscriber linkage](evidence/headless/linkage.txt) contains only libSystem.

## What the measurements mean

The official [Node release](https://github.com/emqx/MQTTX/releases/tag/v1.14.1) and [Rust preview](https://github.com/emqx/MQTTX/releases/tag/cli-rs-v0.1.0-preview-rs.1) are distinct programs from Electron. The default client bundles Node. The preview uses its own MQTT implementation. We ran the pinned arm64 release assets directly, without npm, a container or a separate Node runtime for either client. [Download digests and licenses](evidence/headless/hashes.sha256) pin the actual artifacts. See [the CLI documentation](https://mqttx.app/docs/cli/get-started) and the captured [Node](evidence/headless/mqttx-cli-macos-arm64-help.txt) and [Rust](evidence/headless/mqttx-cli-rs-macos-arm64-help.txt) help.

**Two experiments answer different questions.**

1. For the CLI comparison the output is a complete, pretty-printed JSON packet stream on stdout redirected to a regular file. This includes topic, payload text, fixed header metadata, remaining length and the full byte array. Stable MQTTX and Sounding write identical bytes for this fixture. Rust puts topic before length. The [independent Blood oracle](app/headbench.blood) separately derives both serializations from the sequence number, without using the subscriber or its JSON formatter. Every byte must match the appropriate file with cmp. There is no terminal, text renderer or subscriber-side database. A native JSON writer can group several records into one write. Each executable retains its own I/O policy. This comparison includes serialization, buffering and writes.
2. For the UI comparison the native CLI uses --trace. Its [sink](headless/sub.blood) and the [desktop sink](app/main.blood) both call the same [trace writer](app/tape.blood) from the same [socket and MQTT pump](app/live.blood). The desktop follows its live tail. Both finish at the same byte threshold. The window additionally records the last visible notification as renderMs. This compares the whole cost of the two front ends, including their scheduling, flush policy, app launch and event loops. It cannot attribute every difference to drawing alone. Binary trace times vary. The [verifier](app/verify.blood) checks every stored topic, payload, QoS, ID multiplicity and order, and compares each private replay delivery to the independent state model.

The tests used a 10-core Apple M5 with 24 GiB, macOS 27.2.1, Blood 0.0.25, Node 26.11.1 for process coordination, and Mosquitto 2.0.22. Each row used a new broker, new HOME, client ID desk, clean MQTT 3.1.1, TCP loopback, one plant/# subscription at QoS 1, source publishes at QoS 0 and a private 1,200,000-message queue. The Rust client advertised a 30-second keepalive. The others advertised 60 seconds. All streams finished within the shorter interval. The trigger for startup is the broker subscription log. This includes process creation and protocol setup. Desktop startup includes its automatic Connect button press and handshake. Earlier desktop numbers ended when the window became usable.

The [driver](app/headbench.blood) warms all five cases with 10,000 messages and rotates the three CLI positions across three trials. It alternates desktop and headless trace order. Each quiet trial sends 32 single-message publishes, waiting 80 ms after observing each complete output. Each burst uses one uncapped publisher and exactly 1,000,000 messages with 100 intentional ID repeats. No reconnects or probe gaps occur during the burst. Payloads are short ASCII strings. Results are specific to that workload. A separate reference subscriber captures each source stream. We use one producer per burst and include its startup. Backpressure and the broker can limit the observed rate.

The [file observer](app/observe.blood) samples length using seek and tell, with a nominal 100 µs sleep for probes and 1 ms for bursts. OS scheduling can lengthen those intervals. No parsing or JSON pipe is in the observer path. Each latency runs from the publisher's post-write timestamp to observing all bytes through that record. Burst latency uses every thousandth record. Throughput runs from launching the producer to observing the final complete record. Neither client shutdown nor verification is timed. Files are buffered by the OS. The test measures availability to a reader, without a durability guarantee. Sub-millisecond differences near the polling interval deserve caution.

The [Darwin sampler](app/sample.blood) collects main and descendant RSS and physical footprint every 50 ms. RSS includes shared pages. Physical footprint is the OS charge. The main process lifetime physical maximum captures peaks between samples. Idle is the median while subscribed before traffic. Steady is the median of a 1.1 s period after completion. Peak RSS is the largest simultaneous tree sample. Test-only broker, witness and coordinator memory are logged separately. Publisher, sampler, watcher and OS compositor memory are outside the client tree. No external VM, container or browser is required. [Raw files](evidence/headless) retain load averages, process counters, timestamps, version checks and broker logs. The advisory lock serializes participating benchmark suites. It does not prevent normal system load.

## Reproduce

Run from mqttx/ in a fresh copy on an Apple silicon desktop. Build the [local prerequisites](BENCHMARK.md#reproduce) first if necessary. The combined experiment includes a visible desktop window. The subscriber itself needs no window server. Existing trial directories are never overwritten. For another run, choose a new lowercase series label instead of sub.

```sh
./build-cli.sh test
./build.sh lab
./lab/setup.sh broker
./lab/get-cli.sh
.lab/headbench fixture
python3 lab/locked.py .lab/headbench run sub
.lab/headbench audit sub
.lab/headreport sub >evidence/headless/report.csv
```

The setup scripts download the pinned original clients and build the local broker in .lab/. The broker-only flag skips installing or launching Electron. Reserve roughly 6 GB for the full output files and reference streams. The product does not require these files. [The implementation notes](DECISIONS.md#headless-comparison) describe the Blood entry points and build and process-control exceptions.
