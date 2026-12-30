# Sounding latency, memory and throughput

The later [headless comparison](HEADLESS.md) selects the desktop or CLI output sink at build time. To reproduce this earlier desktop-only revision, apply `patch -p0 < evidence/headless/desktop-only.patch` in a fresh project copy first. The [restoration check](evidence/headless/restore.log) matched the original app sources and build script.

**Isolated display p95 was 4 ms for Sounding and 8 ms for MQTTX Desktop.** These are 96 observations per app, each with a quiet period. The old loop lost most of its time waiting for a redraw. The old external observer also stalled while measuring memory. The two delays were independent.

In the three matched uncapped runs, Sounding reached **245,881 messages/s median and 273,673/s best** through storage and visible tail. MQTTX reached **42,367/s median and 42,679/s best** through both conditions. MQTTX displayed the last ID earlier than its database completed.

## Isolated latency

The [three paired trials](evidence/isolated.csv) each issued 32 probes separated by at least 80 ms. Each probe got its own MQTT publisher connection. Timing starts after writing the PUBLISH packet. Polling the visible control, the local connection and the OS scheduler all contribute to this result.

| Display delay | MQTTX Desktop | Sounding | Speed ratio |
| --- | ---: | ---: | ---: |
| Pooled p50 | 6 ms | 2 ms | 3.0000× |
| Pooled p95 | 8 ms | 4 ms | 2.0000× |
| Trial p95 | 8, 8, 7 ms | 4, 4, 4 ms | |

The Electron adapter uses the latest message text in the rendered DOM. The native app emits the last row title after displayIfNeeded. Both use millisecond observations. Polling, IPC and renderer scheduling differ. Neither path measures monitor scanout. All [witness streams](evidence/isolated.witness.sha256) and persisted IDs matched through the subsequent 10,000-message fill.

## Before and after on the same sampler

The [separate native A/B series](evidence/tuning/native.csv) compares the saved unmodified app with the release on the same machine. Both used the new sampler. With 96 spaced messages per build, **p95 fell from 20 to 3 ms** (6.6667×) and p50 fell from 16 to 2 ms (8×). Individual p95 values were 20, 20, 18 ms before and 4, 3, 3 ms after. The matched MQTTX comparison above used different runs of the same release. The earlier 63 ms result used the slower observer, so dividing 63 by 3 would overstate the improvement.

The next table uses trial medians across three uncapped one-million-message bursts per build. Memory growth is the median of each trial's steady reading minus its own connected idle reading. The app remained visible with the same controls, profile, trace capacity and row count. [Each witness](evidence/tuning/native-witness.sha256) matched the desktop study. [All six replay audits](evidence/tuning/native-audit.txt) passed.

| Sounding | Previous | Current | Change |
| --- | ---: | ---: | ---: |
| Idle physical footprint, KiB | 28,592 | 25,632 | −10.35% |
| Steady physical footprint, KiB | 49,249 | 31,872 | −35.28% |
| Physical footprint growth, KiB | 20,561 | 6,112 | −70.27% |
| Sampled peak physical footprint, KiB | 60,913 | 43,664 | −28.32% |
| OS lifetime peak physical footprint, KiB | 60,961 | 44,176 | −27.53% |
| Idle RSS, KiB | 108,480 | 96,576 | −10.97% |
| Steady RSS, KiB | 140,096 | 113,280 | −19.14% |
| RSS growth, KiB | 31,584 | 16,736 | −47.01% |
| Peak RSS, KiB | 141,184 | 114,400 | −18.97% |
| Startup, ms | 174 | 152 | 1.1447× |
| Stored and visible messages/s | 257,201.65 | 256,541.82 | 0.9974× |
| Trace, bytes | 38,889,038 | 38,889,038 | 0.00% |
| Installed bundle, bytes | 437,109 | 437,189 | +0.02% |

The history index had the largest proportional reduction. Its logical size fell 99.59%. The [previous allocation report](evidence/tuning/priorbase-max-footprint.txt) showed 14 MB of dirty large allocations. That category disappeared from the [batch prototype snapshot](evidence/tuning/batch-max-footprint.txt). The whole window still carries a substantial fixed cost. In a [diagnostic launch](evidence/part-max.json) the process reached 79,136 KiB RSS at AppKit launch and 91,440 KiB with the empty timeline. RSS includes shared and clean pages. The physical footprint is the OS charge and can change when backing buffers become reclaimable. Current steady physical footprints ranged from 31,664 to 37,120 KiB, and OS lifetime peaks ranged from 43,696 to 49,024 KiB. This study used saved profiles. Field editing and large or unusual payloads can increase memory use.

The [paired burst times](evidence/tuning/native-run.log) were 3.887–3.930 s before and 3.892–3.933 s after. Median throughput fell 0.26%. There is no evidence of a throughput gain over the previous native app. The [pooled measurements](evidence/tuning/pooled.csv) show a live p50 / p95 of 245 / 358 ms before and 286 / 349 ms after (0.8566× / 1.0258×). Burst filter latency moved from 5 / 15 to 10 / 13 ms (0.5000× / 1.1538×). For quiet runs the filter changed from 6 / 17 to 12 / 18 ms. Filters still wait for a UI tick. The latency improvement is specific to incoming messages.

## Uncapped million-message bursts

[All six witness files](evidence/uncapped.witness.sha256) were byte-identical. Each contained the expected 100 intentional adjacent repeats. The [Blood checker](app/pool.blood) found zero missing, extra, incorrect or out-of-order messages in the Sounding traces and MQTTX timelines. MQTTX's physical insertion sequence had [9,380](evidence/uncapped-1-x-insert.json), [7,923](evidence/uncapped-2-x-insert.json) and [6,990](evidence/uncapped-3-x-insert.json) backwards transitions. Ordering the same rows by createAt and id, as the desktop does, gave [zero](evidence/uncapped-1-x-timeline.json) in each trial. The broker reported no outgoing drops in this series.

[Three alternating pairs](evidence/uncapped.csv) used MQTTX Desktop 1.14.1 arm64, Sounding and a separate local Mosquitto 2.0.22 instance per run on one 10-core M5 Mac with 24 GiB memory. The rows below use trial medians except the two best rates and the [pooled p50 and p95 observations](evidence/tuning/desktop.csv). Rates divide one million by wall time through the named completion condition. All rates include the producer, broker and desktop. We checked final storage separately for every trial.

| Uncapped stream | MQTTX Desktop | Sounding | Ratio or change |
| --- | ---: | ---: | ---: |
| Last row visible, messages/s | 120,033.61 | 245,881.49 | 2.0484× |
| Best visible, messages/s | 121,936.35 | 273,672.69 | 2.2444× |
| All rows stored and tail visible, messages/s | 42,367.50 | 245,881.49 | 5.8035× |
| Best stored and visible, messages/s | 42,678.50 | 273,672.69 | 6.4124× |
| Startup, ms | 1,121 | 155 | 7.2323× |
| Live lag p50 / p95, ms | 4,443 / 5,309 | 266 / 348 | 16.7030× / 15.2557× |
| Filter p50 / p95, ms | 43 / 46 | 9 / 14 | 4.7778× / 3.2857× |
| Idle RSS, KiB | 693,024 | 96,624 | −86.06% |
| Steady RSS, KiB | 1,508,880 | 113,248 | −92.49% |
| Peak RSS, KiB | 1,536,608 | 114,320 | −92.56% |
| Idle physical footprint, KiB | 584,755 | 25,776 | −95.59% |
| Steady physical footprint, KiB | 1,356,788 | 31,776 | −97.66% |
| Peak physical footprint, KiB | 1,371,332 | 43,584 | −96.82% |
| Profile growth, bytes | 343,239,154 | 38,889,006 | −88.67% |
| Message store, bytes | 301,281,280 | 38,889,038 | −87.09% |

| Pair | Order | MQTTX sent / visible / stored, s | Sounding sent / visible / stored, s |
| --- | --- | --- | --- |
| 1 | X then S | [3.586 / 8.331 / 23.431](evidence/uncapped-1-x.json) | [3.981 / 4.284 / 4.284](evidence/uncapped-1-s.json) |
| 2 | S then X | [3.044 / 8.346 / 24.084](evidence/uncapped-2-x.json) | [3.401 / 3.654 / 3.654](evidence/uncapped-2-s.json) |
| 3 | X then S | [3.374 / 8.201 / 23.603](evidence/uncapped-3-x.json) | [3.713 / 4.067 / 4.067](evidence/uncapped-3-s.json) |

The slowest complete rates were 41,521.34 and 233,426.70 messages/s. Across all three tests, peak RSS ranged from 1,506,272 to 1,669,392 KiB for MQTTX and 114,304 to 114,448 KiB for Sounding. The MQTTX trial with median peak RSS had 240,256 KiB in its main process and 1,296,352 KiB in helpers. Three to four Electron helpers appeared in the samples. The separate broker peaked at 67,712–68,560 KiB for MQTTX and 10,304–10,320 KiB for Sounding. Independent witness and Node driver maxima were 1,968 and 62,576 KiB for MQTTX, 2,000 and 48,304 KiB for Sounding.

The producer finished only 253–354 ms before Sounding showed the last ID. Sender time varied across trials. This limits how much these figures reveal about client-only capacity. A visible tail proves that a control advanced. The two apps differ in how many messages they render per update and in what they save. Sounding appends a compact trace, while MQTTX inserts into its full application database. The [original workload notes](BENCHMARK.md) describe the UI and storage differences.

## Pacing, reconnects and filters

[One staged million per app](evidence/paced.csv) retained the original 12,000/s producer target and the original 200,000-message queue. The publisher forced a reconnect after 1,000, 10,000 and 100,000 sends. Active time excludes the eight single probes and the pauses between stages. Each app has 1,000 live checkpoints and ten filter samples. The 95th percentile of ten samples is the maximum. Lower time and higher throughput are better. Speed ratios above one favor Sounding. Byte and memory changes use MQTTX as the denominator.

| Staged stream | MQTTX Desktop | Sounding | Ratio or change |
| --- | ---: | ---: | ---: |
| Launch to usable, ms | 1,063 | 165 | 6.4424× |
| Active messages/s | 11,766.00 | 11,967.07 | 1.0171× |
| Eight single probes p50 / p95, ms | 3 / 4 | 2 / 2 | 1.5000× / 2.0000× |
| Live lag p50 / p95, ms | 534 / 1,010 | 36 / 61 | 14.8333× / 16.5574× |
| Filter p50 / p95, ms | 42 / 50 | 9 / 18 | 4.6667× / 2.7778× |
| Idle RSS, KiB | 678,864 | 96,464 | −85.79% |
| Steady RSS, KiB | 989,664 | 112,976 | −88.58% |
| Peak RSS, KiB | 989,792 | 114,256 | −88.46% |
| Idle physical footprint, KiB | 568,803 | 25,680 | −95.49% |
| Steady physical footprint, KiB | 813,827 | 36,224 | −95.55% |
| Peak physical footprint, KiB | 897,843 | 48,144 | −94.64% |
| Installed bundle, bytes | 362,510,557 | 437,189 | −99.88% |
| Profile growth, bytes | 311,460,143 | 38,889,334 | −87.51% |
| Message store, bytes | 304,156,672 | 38,889,366 | −87.21% |

[MQTTX](evidence/paced-1-x.json) used 200,528 KiB in the main process and 789,264 KiB across four helpers at peak RSS. [Sounding](evidence/paced-1-s.json) had no helpers. The separate broker, witness and Node driver peaks were 10,336 / 1,968 / 65,936 KiB and 10,400 / 1,968 / 52,064 KiB respectively. The generator and sampler are test tools outside these totals. Reconnect through visible retained delivery took 1,023–1,036 ms and 1,012–1,022 ms. The source capped throughput here.

The [three short pairs](evidence/tuned.csv) also show costs. Median startup was 1,065 vs 126 ms (8.4524×) and peak RSS was 948,848 vs 113,440 KiB (−88.04%). Median throughput for 9,992 active rows was 11,538.11 vs 10,495.80/s (0.9097×). With no deliberate quiet gap, the 24 pooled probes took 3 / 9 vs 2 / 10 ms at p50 / p95 (1.5000× / 0.9000×). Two Sounding probes took 10 ms. A single message within 3 ms of the previous data paint can still wait for the next frame. Pooled short filter times were 12 / 20 vs 14 / 21 ms (0.8571× / 0.9524×). The length and timing of a run affect the comparison.

The [paced witnesses](evidence/paced.witness.sha256) also matched. [Sounding](evidence/paced-1-s-tape.json) and [MQTTX](evidence/paced-1-x-timeline.json) persisted 1,000,003 deliveries each, including retained IDs 1, 1 and 90,001. The [replay audit](evidence/paced.audit.log) compared every routed event against the independent state model. Four sessions, two synthetic retained restorations and 1,000,005 deliveries matched with zero discrepancies.

## Why isolated messages took so long

The old loop handled UI work before reading from the socket. If the window had just repainted, even one packet had to wait until the next 16 ms tick. A 3 ms idle sleep could add another delay. The old observer also waited for the publishing process to exit, checked the UI every 16 ms and synchronously ran ps for the whole machine every 200 ms. During that command it could neither receive Sounding's notification nor check the Electron view. The 63 ms p95 in the initial million-message test was the maximum of eight external probe timings.

I added microsecond wall-clock timestamps after the publisher write, socket read, MQTT decode and capture queueing, start of flush and UI redraw, and return from AppKit displayIfNeeded. These are same-machine measurements through updating the native control. Actual panel scanout is outside this test. Percentiles come from separate intervals and do not add. See [per-stage percentiles](evidence/tuning/latency.csv).

- [100 original probes](evidence/prior.json) showed 20.308 ms p95 to native redraw, including 17.170 ms p95 waiting for the UI tick. The old observer reported 52 ms p95. The longest in-app path was 21.204 ms. Turning off [broker Nagle batching](evidence/prior-nd.json) left redraw p95 at 20.515 ms.
- [The first wake-up experiment](evidence/wake-normal.json) reached 0.990 ms native redraw p95 while the observer still reported 51 ms. The [updated external sampler on the original loop](evidence/trace-old.json) measured 17 ms p95 across 100 probes. This separated observer error from the app delay. The first prototype still waited for a frame when probes arrived back-to-back. [That failure](evidence/trace-fast.json) led to a separate short repaint interval for a single message.
- [64 spaced probes before](evidence/quietbase.json) and [64 after the scheduling and batch changes](evidence/quietbatch.json) used the same sampler, with an 80 ms gap after each observation. Native write-to-redraw p95 fell from 17.436 ms to 2.487 ms. The external observer saw 18 ms and 4 ms respectively. These diagnostic builds have extra instrumentation. The matched release series is separate.

| Component p95, ms | Original loop | Tuned prototype |
| --- | ---: | ---: |
| Socket write through broker to read | 2.944 | 0.166 |
| Decode and queue capture | 0.020 | 0.018 |
| Wait for UI work | 13.705 | 0.032 |
| Flush, update controls and redraw | 2.513 | 2.313 |
| End-to-end native control update | 17.436 | 2.487 |

## Changes and trade-offs

- [main.blood](app/main.blood) now reads before drawing and waits on socket readiness during idle periods. A single arrival can bypass the next 16 ms tick after 3 ms since the previous data paint. Larger batches remain coalesced. Connection, trace and playback changes have separate invalidation checks. The loop still allows native input and timers to progress when no packets arrive.
- [client.blood](vendor/client.blood) previously shifted the unread bytes for each frame and shifted the event vector for every removal. It now decodes along a cursor, compacts the remaining partial packet once per read and moves the complete FIFO to [live.blood](app/live.blood). The read buffer is 16 KiB. The capture writer reuses its allocation up to 64 KiB. In exploratory million-message runs the [layer variant](evidence/layer-max.json) and [batch variant](evidence/batch-max.json) reached similar end-to-end rates. Batch delivery reduced sampled live p95 from 366 to 199 ms in that pair. A single comparison does not establish an independent capacity gain.
- [tape.blood](app/tape.blood) keeps a 32-bit offset every 128 records, the latest 256 offsets and one cached page of 129 offsets. At one million records that is 32,792 logical bytes against 8,000,000 previously, excluding vector capacity and metadata. A random historical miss walks up to 128 frame headers. The binary trace format, disk cap and visible row count are unchanged. [Tests](app/tests.blood) cover boundaries, wraparound, a read followed by an append, reopen and partial MQTT frames.
- [window.blood](app/window.blood) starts with the Connect button as the first responder. Focusing an editor can load more input-method resources. The startup autorelease pool is drained immediately. The measurements use a saved profile. Manually editing text or using different input methods can change memory use. An experiment skipping AppKit finishLaunching saved little and was rejected. The release uses normal AppKit launch.

## Maximum-throughput protocol

The previous comparison was producer-paced. In the new burst test, RATE=0 bypasses the publisher's pacing sleep. One source sends one million messages on a single connection with no pauses, probes, reconnects or rate limit. It still builds the same frames, batches socket writes and publishes IDs. An independent Mosquitto subscriber records all messages. Each result includes the cost of starting the publisher. Socket backpressure, the broker, observer sampling, storage and competing machine load all affect throughput. The maximum here means the fastest verified complete burst seen on this machine. It does not establish an absolute or indefinitely sustainable client ceiling.

The original 200,000-message queue exposed a loss case. [Mosquitto logged outgoing drops](evidence/tuning/limited-broker.log) for desk. The [witness](evidence/tuning/limited-witness.json) saw 1,000,000 sends. MQTTX showed the last ID but saved only [698,277 rows](evidence/tuning/limited-timeline.json). Its insertion order contained [3,722 backwards transitions](evidence/tuning/limited-insert.json), while its display sort contained zero. The log identifies broker drops on that connection without assigning every gap to a specific implementation. Sounding's [batch prototype](evidence/tuning/batch-max-tape.json) saved the entire burst under that queue limit. The failed MQTTX run is excluded from lossless rates.

For the final uncapped pairs both sides receive a fresh 1,200,000-message broker queue. All other workloads keep the 200,000 setting. The Node adapter waits for the final visible ID, then checks the highest SQLite rowid every 50 ms in burst mode. The fresh database starts with zero messages. This check is followed by a full post-run payload, order and ID audit. Sounding flushes its append buffer before announcing the displayed row. The store completion time is an observed upper bound for data available to another reader. Neither measurement proves survival of power loss. Do not use a visible-tail rate as a storage rate when the two diverge.

## Verification

The [30 tests](evidence/tuning/tests.txt) ran with the verdict cache disabled. The [eight native release tests](evidence/tuning/app-release.txt) also passed. A clean build in a private directory [matched all eight hashes](evidence/tuning/clean-check.txt) for the workbench and lab executables. The [pre-change reconstruction](evidence/tuning/old-restore.log) matched the saved source and [rebuilt to the saved executable hash](evidence/tuning/rebuilt-before.log). Only the AppKit, Objective-C and libSystem libraries are linked by the product. The compiled lab tools are separate entry points. No broker, Electron process, VM or browser is needed to inspect or replay a trace.

The [raw run log](evidence/tuning/retest.log), [desktop percentiles](evidence/tuning/desktop.csv), [exploratory runs](evidence/tuning/variants.csv) and individual JSON files retain the measurement order, counts, latencies, stage durations, RSS samples and load. Desktop burst trials began with one-minute load averages between 3.24 and 3.94. The lock serializes participating projects' performance runs but cannot exclude other machine activity. Sampling can miss brief peaks. A process tree also excludes the shared system compositor.

## Reproduction

Use the [initial environment and setup](BENCHMARK.md#reproduce) on an Apple silicon desktop. The following commands run from mqttx/ with new trial directories. The broker uses loopback port 28873, CDP uses port 19234, and no test process should already be using either port. Run a fresh copy of the project without the old .lab tree or choose new trial labels in the script. The original binaries and test profiles are separate from the product.

```sh
./build.sh lab
./lab/setup.sh
python3 lab/locked.py ./lab/retest.sh
./lab/verify-series.sh tuned short
./lab/verify-series.sh isolated quiet
./lab/verify-series.sh paced large
./lab/verify-series.sh uncapped burst
```

The [runner](app/bench.blood) executes the three-pair series in X/S, S/X, X/S order after warm-ups. X is the official MQTTX Desktop 1.14.1 and S is Sounding. The short and paced workloads retain the first study's eight single-message probes, 12,000/s target and forced reconnects between stages. The isolated series uses 32 probes per trial, each followed by 80 ms of quiet, then fills to 10,000. Ten alternating topic searches follow each workload. The burst series skips the isolated probes. A zero for an unmeasured CSV field means no sample, including stored throughput outside burst mode. Raw trial data is in evidence/<series>-<trial>-<side>.json. For the limited-queue diagnostic run, set SMALL_QUEUE=1 and use a new label with node lab/trial.mjs limited x 0 0 8 1000000.

[The sampler](app/sample.blood) walks the child tree outside Node every 50 ms using proc_listchildpids and proc_pid_rusage, version 4. It reports KiB. The rss tuples contain elapsed ms, phase, main RSS, helper RSS, helper count, broker RSS, independent subscriber RSS, Node driver RSS, main physical footprint, helper physical footprint, and main lifetime maximum physical footprint. RSS includes shared pages and can double-count them. The macOS physical footprint measures memory charged to the process. Tree peaks use simultaneous samples. The root lifetime maximum is a separate process-only statistic. Test infrastructure is outside each app tree. There are no VMs, containers or external browser processes required by the product.

The observer still waits for the single-message publisher process to close. It checks every 1 ms for an isolated probe or filter and every 50 ms for live progress. Live lag measures the first observed tail reaching or passing each thousand-message watermark. A large jump counts for all crossed IDs. It says nothing about whether each message was painted. The same final-ID, full timeline and persistence checks are required in addition. [Raw stage clocks](evidence/quietbatch.json) use microseconds in sendUS and traces. The trace array stores received count, read, decoded, pre-flush and post-display timestamps. Enable those clocks with SOUNDING_TRACE=1 on a native trial. The baseline and intermediate build results describe the experiments performed in this workspace.

### Rebuild the pre-change binary for a native A/B run

I saved the original app before modifying it. These steps reproduce its sources in a fresh subdirectory. Use the preceding setup and current lab binaries. The [reverse app delta](evidence/tuning/old-app.patch) and [client delta](evidence/tuning/client.patch) apply only inside the disposable copy.

```sh
mkdir .lab/before
cp -R app vendor build.sh workspace.blood Info.plist .lab/before/
(
  cd .lab/before
  patch -p0 < ../../evidence/tuning/old-app.patch
  patch -R vendor/client.blood < ../../evidence/tuning/client.patch
  shasum -a 256 -c ../../evidence/vendor.sha256
  ./build.sh
)
python3 lab/locked.py .lab/compare run
.lab/compare audit
.lab/pooled tuned isolated paced uncapped before-quiet after-quiet before-burst after-burst
```

The [native comparison runner](app/paired.blood) warms both releases and alternates their order for three pairs per workload under the same observer and broker. It uses the same one-million-message burst as the desktop tests and 32 spaced probes per quiet trial. The [pooled report](app/pool.blood) checks the witness, expected counts, retained IDs, message order, payloads, replay and completion, then computes nearest-rank percentiles over the underlying observations. It records SQLite insertion reversals separately. A [negative test](evidence/tuning/audit-injection.txt) changed the missing count in a copy of a witness report to one. The checker rejected it. For desktop-only reproduction, pass just the first four series to .lab/pooled.

The [measured binaries](evidence/tuning/binaries.sha256) identify the lab tools and both releases by SHA-256. The product requires only the system libraries in [DECISIONS.md](DECISIONS.md). The two lab drivers, reference apps, broker, sampler, publisher and checkers are separate executables.
