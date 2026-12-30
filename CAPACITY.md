# Headless MQTT subscriber capacity

This study used the previous subscriber. See [the latest JSON performance results](PERFORMANCE.md) for the optimized release and instructions for rebuilding the earlier version.

**Sounding's fastest complete JSON run reached 4.21 million messages/s.** Across three 25-million-message runs, the median was **3.91 million/s**. Those figures use small synthetic payloads, direct loopback TCP and buffered file output. With real tram events the same subscriber wrote **253,216 JSON messages/s** directly and **240,519/s** through Mosquitto.

- **Small messages** saturated Mosquitto at about one CPU core. Replacing the original uncapped publisher with a prebuilt stream changed median throughput by just 0.13% with the second subscriber present.
- **MQTTX Rust** spent much of its time sending each JSON record separately. Grouping the same output accelerated the Rust rebuild 6.47× on direct TCP. On the original broker workload it closed the entire observed gap to Sounding.
- **Real messages** changed the result. Each expanded JSON record averaged 6.24 kB. Bypassing the broker gained only 5.28% for JSON but quadrupled the rate for binary capture. The next place to investigate for large JSON records is serialization and file output.

## Maximum observed throughput

Each row covers three complete runs of the shipped Blood CLI on one TCP connection per run. The endpoint sends prebuilt MQTT 3.1.1 QoS 0 deliveries with no rate limiter. Clients request a subscription at QoS 1. All rates include MQTT decoding and complete file output. No row discards the payload.

| Direct workload | Messages per run | Median messages/s | Slowest | Fastest | Median peak RSS |
| --- | ---: | ---: | ---: | ---: | ---: |
| Small JSON | 1,000,000 | 3,735,148 | 3,702,072 | 3,926,743 | 2,592 KiB |
| Small JSON | 5,000,000 | 4,075,913 | 4,046,502 | **4,209,952** | 2,496 KiB |
| Small JSON | 25,000,000 | **3,905,428** | 3,651,551 | 3,976,130 | 2,576 KiB |
| Small binary capture | 1,000,000 | 8,579,714 | 7,176,484 | **8,581,923** | 2,384 KiB |
| HSL JSON | 77,428 | 253,216 | 238,045 | **261,536** | 2,384 KiB |
| HSL binary capture | 77,428 | 1,004,358 | 983,650 | **1,245,664** | 2,208 KiB |

Each extended JSON run wrote 9,238,896,200 bytes in 6.29–6.85 seconds, with a median of 1.44 GB/s. Excluding the first and last million records gives 3.92 million/s for the median middle interval. See the per-million completion times for [run 1](evidence/limit/check-1-extended.json), [run 2](evidence/limit/check-2-extended.json) and [run 3](evidence/limit/check-3-extended.json). Peak physical footprint had a median of 1,824 KiB. OS file cache and the source's preloaded packets are outside the client.

The binary capture result for small messages is a short burst of about 117 ms. Its file contains 38,889,038 bytes per million messages. It avoids the JSON string and decimal array of payload bytes. Use this result for recording only. These are measured rates for one subscriber on this host. They cannot predict indefinite durable writes, WAN latency, TLS or QoS 1 and 2 publish throughput.

## Confirmation on the original broker workload

These three rotated trials per client preserve the original on-demand publisher, Mosquitto and second subscriber. The witness records its own independent copy of every message. All clients receive one million messages and write full JSON to regular files. Compare these rows within this series. The host load changed between studies.

| Subscriber | Median messages/s | Trial range | Median completion | Broker CPU as fraction of one core | Median peak broker RSS |
| --- | ---: | ---: | ---: | ---: | ---: |
| Official Rust preview | 154,327 | 119,105–156,600 | 6.480 s | 57.5% | 57,664 KiB |
| Diagnostic Rust with grouped output | **287,434** | 219,221–291,693 | 3.479 s | 99.0% | 10,288 KiB |
| Shipped Sounding | 267,107 | 246,384–276,478 | 3.744 s | 98.0% | 10,288 KiB |

Shipped Sounding was 1.7308× as fast as stock Rust. The diagnostic build reached 1.8625× stock Rust, or 7.61% above Sounding. The diagnostic and Sounding ranges overlap, and Sounding finished ahead in one of the three rounds. Both drove the broker close to one full core. With stock Rust the broker used more memory, and JSON output kept growing for another 2.90–4.88 seconds after the publisher finished sending. Those observations are consistent with a backlog on the slower subscriber path.

## Why the Rust preview was slower

The largest measured cost was how the preview sent JSON to stdout. The [unmodified release](https://github.com/emqx/MQTTX/releases/tag/cli-rs-v0.1.0-preview-rs.1) calls a locking line writer and flushes for every message. Sounding groups complete records while busy and flushes on return to its poll loop. The direct tests use the same small packets and full regular-file output. Each client writes 369,555,848 bytes. MQTTX Rust places the topic field before the length field. Sounding matches the order used by stable MQTTX. Each variant was checked against its own expected order. Rates are medians of three one-million-message bursts. CPU and call counts are per burst across all subscriber threads.

| Direct JSON subscriber | Messages/s | User CPU, s | Kernel CPU, s | Unix calls | Context switches |
| --- | ---: | ---: | ---: | ---: | ---: |
| Official Rust executable | 221,420 | 2.165 | 4.952 | 4,208,551 | 1,092,778 |
| Exact source rebuild | 216,679 | 2.206 | 5.076 | 4,266,214 | 1,122,312 |
| Rebuild, group writes | **1,402,928** | 0.875 | 0.420 | 321,511 | 149,280 |
| Rebuild, current-thread runtime | 258,346 | 0.814 | 2.717 | 2,022,041 | 15,290 |
| Rebuild, both changes | 1,211,873 | 0.563 | 0.083 | 27,617 | 14,912 |
| Sounding, write each record | 552,435 | 0.277 | 1.497 | 1,002,799 | 1,276 |
| Shipped Sounding | **3,735,148** | 0.174 | 0.060 | 8,435 | 147 |

- The unmodified Rust rebuild was 2.14% slower than the official release. Changing only the output path preserved every formatted byte and raised its median throughput **6.4747×**. Unix calls fell 92.46% and context switches fell 86.70%. The diagnostic still formats each message with the original Serde function. Grouping removes most of the per-message locking, write and flush work together. This experiment cannot separate their individual contributions.
- Switching Tokio to a single thread alone raised throughput 19.23%. With grouped writes, switching to a single thread lowered throughput 13.62%. Fewer context switches do not guarantee a faster pipeline. The multithreaded version can overlap work.
- The reverse control made Sounding write a complete JSON object on every delivery. Its throughput fell **85.21%**. This reproduces much of the penalty independently of Rust.
- Sounding was still 2.6624× faster than the buffered Rust variant on direct small packets. Rust's per-message event queue, task scheduling, allocation and formatting are plausible contributors. We did not separately isolate that remaining gap. The result is specific to these implementations, output policies and workload.

## Where the small-message pipeline saturates

| One million publishes | Median messages/s | Trial range, messages/s | Broker CPU as fraction of one core |
| --- | ---: | ---: | ---: |
| Original publisher → validating socket | 20,461,614 | 14,576,622–22,048,772 | — |
| Prebuilt bytes → validating socket | 194,969,780 | 95,849,708–251,319,427 | — |
| Original → Mosquitto → Sounding JSON + witness | 271,688 | 266,852–293,208 | 98.9% |
| Prebuilt → Mosquitto → Sounding JSON + witness | 272,040 | 271,398–290,351 | 98.9% |
| Original → Mosquitto → Sounding JSON alone | 356,536 | 332,359–366,136 | 99.2% |
| Prebuilt → Mosquitto → Sounding JSON alone | 361,079 | 349,374–362,981 | 99.7% |
| Direct prebuilt TCP → Sounding JSON | 3,735,148 | 3,702,072–3,926,743 | — |

The first two rows count messages represented by the bytes received. The drain checks the entire buffer after timing. It does no subscriber work. Its short transfers are sensitive to startup and scheduling. They establish that generation alone can supply more than this broker path consumes.

With the witness present, prebuilding the packets increased median throughput by 0.13%. Without the witness, it improved throughput by 1.27%. Removing the second subscriber improved the original stream by **31.23%**. Bypassing the broker improved the prebuilt single-subscriber path another **10.3444×**. Mosquitto consumed almost one full core while busy. Taken together these results identify the broker and fan-out as the bottleneck for this small-packet configuration. They explain why the original publisher appeared to take several seconds. Its socket writes had to wait for the broker. This finding does not apply unchanged to the slower CLI clients or to large messages.

## Real tram traffic

One pass of all 77,428 messages, accelerated in original file order. Each broker test has one subscriber and no witness. The independent reference files cover every output byte. JSON and native traces are separate workloads.

| Client and path | Median messages/s | Trial range | Median peak RSS | Median peak physical |
| --- | ---: | ---: | ---: | ---: |
| MQTTX stable JSON via Mosquitto | 79,029 | 47,057–79,073 | 137,808 KiB | 108,586 KiB |
| MQTTX Rust JSON via Mosquitto | 71,027 | 50,481–76,173 | 8,432 KiB | 3,264 KiB |
| Diagnostic Rust with grouped writes via Mosquitto | 134,607 | 130,369–139,210 | 8,416 KiB | 3,232 KiB |
| Sounding JSON via Mosquitto | **240,519** | 160,921–253,326 | 2,384 KiB | 1,600 KiB |
| Sounding JSON via direct TCP | **253,216** | 238,045–261,536 | 2,384 KiB | 1,600 KiB |
| Sounding binary capture via Mosquitto | **242,770** | 167,917–257,814 | 2,192 KiB | 1,408 KiB |
| Sounding binary capture via direct TCP | **1,004,358** | 983,650–1,245,664 | 2,208 KiB | 1,424 KiB |

Sounding JSON reached 3.0434× the stable rate and 3.3863× the official Rust rate through the broker. The diagnostic Rust build reached 1.8952× the official Rust rate. Sounding used 71.73% less peak RSS than the official Rust build and 98.27% less than stable MQTTX. The three-run ranges are wide, especially on the first pass. The timings do not establish a reliable ordering between the two stock MQTTX clients here.

The output format matters. A real record averages 6,243 JSON bytes including the expanded byte array, against 370 bytes for the earlier fixture. The full JSON file is 483,374,614 bytes. Sounding wrote about 1.50 GB/s via the broker and 1.58 GB/s directly. Removing Mosquitto bought **5.28%** for JSON, versus **4.1371×** for the 42,683,766-byte native trace. The JSON path is near its own observed processing and output rate on these records. We have not separated encoding time from file I/O. Binary recording had considerable headroom behind the same broker.

In the [event-timed slice](evidence/limit/cap-4-native.json), all three clients received all 40 messages. Time from publisher write to a complete record at p50 / p95 (nearest rank) was 0.385 / 0.850 ms for stable MQTTX, 0.259 / 0.403 ms for Rust and 0.266 / 0.371 ms for Sounding. The Rust and Sounding percentiles differ by less than the observer's polling interval. This short check uses event timestamps, with no claim that it reproduces arrival jitter on Helsinki's public network.

## Checks and raw results

The [main run log](evidence/limit/series.log) covers nine warmups, 66 measured bursts and one timed slice. The [confirmation log](evidence/limit/follow.log) adds three warmups and 12 trials. See the [main measurements](evidence/limit/cap.csv), [confirmation measurements](evidence/limit/check.csv) and [individual JSON files](evidence/limit). The tiny, long and extended JSON trials use one, five and 25 million messages respectively. Rows named generator and raw time the two drains. Rows prefixed tram use HSL data. A trailing w on the original or prebuilt row adds the independent witness. The Rust controls are rebuilt, batch, local and both. The single row is the diagnostic Blood build that writes on every message.

[Main verification](evidence/limit/cap.verified.json) and [confirmation verification](evidence/limit/check.verified.json) record a SHA-256 for each checked output. The [audit](limit/audit.mjs) compares the JSON and witness files byte for byte with independent references. The [trace checker](limit/check.blood) validates message boundaries, ordering, flags, timestamps, topics and payloads against wire frames. It [rejected a deliberately corrupted file](evidence/limit/negative.log). Every subscriber file matched. We found no missing, extra, changed or reordered records. Identical copies of a message cannot be distinguished from one another. The two drains compare the actual input with the prebuilt stream in memory. They produce no file hash.

We retained the source archive, input definitions, raw measurements, hashes and logs. Large verified trial files were temporary. Recreate them with the commands below. A [fresh build and test](evidence/limit/rebuild.log) matched the measured Blood executables byte for byte. Neither shipped application changed during this study.

## What was tested

The [earlier CLI study](HEADLESS.md) used **synthetic** traffic. It sent a million messages on three topics, with 4–10 ASCII payload bytes, including 100 intentional adjacent repeats. It is useful for testing per-message costs. It says little about encoding a long payload or routing many distinct topics.

### Recorded public traffic

© Helsinki Region Transport (HSL), 6 October 2026. [HSL open data](https://www.hsl.fi/en/opendata) is licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). [Forum Virium Helsinki](https://github.com/ForumViriumHelsinki/hsl-rt-analysis#data-source) describes its MQTT capture. We used the [archived tram event file](https://bri3.fvh.io/hsl-rt/2026-10-06/2015_20261006_other_messages.txt.gz) for route 2015. The [unchanged archive and attribution](limit/data/README.md) are included in the project for reproducibility. No client attached to the live HSL service.

The archive contains 77,428 event records on 74,387 distinct topics. Payloads range from 202 to 648 bytes with a median of 422. The file includes arrivals, departures and door events, among others. The broker log and TCP packet headers were unavailable. We recreated clean MQTT 3.1.1 connections and QoS 0 PUBLISH frames using each original UTF-8 topic and its original JSON payload. We kept payload whitespace and file order. The packet bytes total 41,522,304 including the new headers. The [data manifest](evidence/limit/data.json) records sizes. These are real messages on an isolated test network. They are not a measurement of the original production broker.

[Vehicle event counts](evidence/limit/event-rate.json) show how different normal traffic is from a saturation test. The route's events span 00:39:30 to 23:25:14 UTC. Across the 81,945 whole seconds including empty ones, the median was one event per second, p95 was three and the maximum was ten. These counts come from the vehicle timestamps in this one route file. They exclude position-only telemetry and other routes. They cannot give the original broker's arrival rate.

The complete file runs as fast as the receiver and source allow. The archive is partitioned by time and has backward steps, so its full order is unsuitable as a wall clock. For a separate low-rate test we used the first 30-second window starting at 13:00:00.911 UTC. The 40 messages span 27.845 seconds. We used the payload's vehicle timestamp, preserving order and sending eight backward steps at the preceding scheduled time. This approximates source timing, without the original network jitter. One broker delivered that slice to all three JSON subscribers and a witness together. This test checks ordinary low-rate behavior. It does not estimate burst capacity.

### Separating costs

- **Publisher drain** accepts the real CONNECT on a fixed loopback socket, then reads into RAM. After stopping the clock it checks the whole byte sequence including retained-publish flags. Compare the original on-demand [publisher](app/stream.blood) with a prebuilt buffer. This stage has no subscriber, routing, JSON or file writes.
- **Broker path** runs Mosquitto 2.0.22 with [the same loopback configuration](lab/headless.conf) as before. The original sends batches of 100 packets. The alternate sender precomputes the same frames and writes up to 256 KiB at once. The additional witness, when enabled, is a separate mosquitto_sub writing topic and payload to a regular file. The app's own complete output is checked in every case. For the original publisher the timer includes process launch and connection setup. The prebuilt sender connects before timing begins.
- **Direct TCP path** uses [a minimal disposable MQTT endpoint](limit/feed.blood) on 127.0.0.1:28875. It accepts a single connection, validates CONNECT and SUBSCRIBE, responds with CONNACK and SUBACK and sends pre-encoded PUBLISH bytes. It has no routing, disk queue, publishing frontend or additional subscriber. QoS 0 deliveries have RETAIN cleared as in the broker path. The released clients still use real sockets, parse MQTT and write the same complete files. This is a client capacity measurement under a fast sender, separate from production broker performance.
- The longer direct JSON trials use five or 25 identical million-message blocks on one TCP connection. The observer records every completed block. Trace tests stay at one million to respect the product's 1,200,000-event capture limit. Every run starts with empty output. The clients use normal buffered regular files. Completion means readable through the final byte, with no fsync or power-loss guarantee. The publisher can block on a full socket. Its elapsed time during a client run cannot by itself identify a publisher bottleneck.
- The file observer uses a nominal 500 µs sleep in burst tests and 100 µs in the timed slice. The burst clock begins just before the prebuilt sender's first write or the original generator's process launch. Publication and file completion are independently timestamped. For timed events, latency runs from the end of each socket write to the first observation of the complete record. Sub-millisecond comparisons are sensitive to scheduling.
- macOS process snapshots use proc_pidinfo and proc_pid_rusage. The reported user and kernel CPU counters, Unix calls and context switches are end minus start, across all threads of the client. They include the two short sampling boundaries. Unix calls include operations other than writes. Tree RSS is sampled separately every 50 ms. The OS high-water physical footprint is a lifetime statistic. The JSON and trace executables have no required external browser or VM. Test drivers, observer, broker and publishers are outside the client process. Timings depend on the 10-core Apple M5, 24 GiB, macOS 27.2.1 and concurrent machine load. The [raw logs](evidence/limit) preserve load, stage clocks, per-process counters and output sizes.

The raw JSON fields `userNS` and `systemNS` contain Mach ticks despite their names. The [Blood report](limit/report.blood) converts these to nanoseconds using mach_timebase_info before writing either CSV. We [checked the conversion](evidence/limit/timebase.txt) against CLOCK_PROCESS_CPUTIME_ID on the test Mac. With a ratio of 125/3, 1,200,052 ticks converted to 50,002,166 ns for a 50,000,000 ns CPU interval. Use the recorded ratio when analyzing the logs on another machine. CPU seconds can exceed wall time on a multithreaded process. Broker utilization is the median of each run's CPU time divided by file completion time. It is approximate because the two measurement windows differ slightly.

### Rust diagnostics

We ran [stable MQTTX CLI 1.14.1](https://github.com/emqx/MQTTX/releases/tag/v1.14.1) on the tram stream. The official Rust binary is [MQTTX CLI 0.1.0-preview-rs.1](https://github.com/emqx/MQTTX/releases/tag/cli-rs-v0.1.0-preview-rs.1), with FlowSDK 0.8.5. We also built the exact tagged sources with Rust 1.94.0 and locked dependencies using the [release workflow](https://github.com/emqx/MQTTX/blob/cli-rs-v0.1.0-preview-rs.1/.github/workflows/cli_rs_preview.yaml). The [packet formatter](https://github.com/emqx/MQTTX/blob/cli-rs-v0.1.0-preview-rs.1/cli-rs/src/packet.rs) creates a pretty-printed JSON string. [The output function](https://github.com/emqx/MQTTX/blob/cli-rs-v0.1.0-preview-rs.1/cli-rs/src/log.rs) locks stdout, writes a line and explicitly flushes it per record. [The event handler](https://github.com/emqx/MQTTX/blob/cli-rs-v0.1.0-preview-rs.1/cli-rs/src/client.rs) sends individual notifications through a bounded 64-slot channel. The subscriber normally runs on a multithread Tokio runtime.

A [comparison-only patch](limit/diagnostic.patch) independently selects two changes. One collects the same pretty-printed messages and writes at 64 KiB or at the known end of this finite stream. The other selects Tokio's current-thread runtime without changing the channel. We test both individually and together. This batching rule would delay sparse messages until a block fills. It is a diagnostic, unsuitable as a drop-in interactive default. The reverse experiment compiles a separate copy of [the Blood subscriber](headless/sub.blood) that writes after each message instead of at 64 KiB or the end of a pump. The stock executables remain unchanged. These tests do not compare Rust and Blood as languages.

## Reproduction

Use an Apple silicon Mac with the [project prerequisites](BENCHMARK.md#reproduce). Run from a fresh project copy. Allow roughly 70 GB for private toolchains, fixtures and complete trial files. The install script uses a project-local Rust toolchain and does not change shell profiles. Setup downloads the releases and build dependencies. During each benchmark all MQTT networking stays on loopback. Keep ports 28873–28875 free.

```sh
./limit/setup.sh
python3 lab/locked.py .lab/limit/series cap >evidence/limit/series.log 2>&1
./limit/post.sh cap
python3 lab/locked.py .lab/limit/follow check >evidence/limit/follow.log 2>&1
./limit/post.sh check
.lab/limit/timebase
```

For another run use a new lowercase label for each series and pass it to the corresponding verification command. Use fresh log filenames. The [Blood driver](limit/series.blood) warms the executables, runs the 22 cases in forward, reverse and permuted order, and finally runs the timed slice. The [second driver](limit/followup.blood) rotates the three broker cases, then runs the extended direct case at the end of each round. [The postprocessor](limit/post.sh) verifies the outputs before producing per-run metrics. [The digests](evidence/limit/digests.txt) identify the release builds, sources, test programs and wire fixtures. Check those paths from .lab/limit and [the harness source hashes](evidence/limit/source.sha256) from mqttx/. See [DECISIONS.md](DECISIONS.md) for the roles of the Rust, Node and shell files.
