# Headless JSON performance

**The optimized Blood CLI processed 338,183 real tram messages/s over direct TCP, up 31.50%. Through Mosquitto the gain was 2.93%.** The direct test takes the broker out of the path. The Mosquitto test measures the full local pipeline.

The Rust investigation closed 93.62% of the measured time gap to the earlier Blood binary. The main factors were per-message task handoffs, temporary buffers and the general pretty-printing path. The Rust builds were experimental controls. The [updated subscriber](headless/sub.blood) contains only the Blood changes.

## Results for the shipped executable

The [fresh series](evidence/perf/fresh.csv) alternates adjacent old and new runs. The [long series](evidence/perf/hold.csv) does the same on one connection per 25 million messages. Rates are medians of complete file output, with the full range in parentheses. Both builds write the same bytes to a regular file. The new version kept the 64 KiB flush threshold and the flush at the end of each network pump.

| Workload | Trials per build | Previous messages/s | New messages/s | Ratio | Change |
| --- | ---: | ---: | ---: | ---: | ---: |
| HSL tram, direct TCP | 5 | 257,168 (227,322–285,181) | **338,183** (283,674–420,697) | 1.3150× | +31.50% |
| HSL tram, Mosquitto | 5 | 252,281 (228,956–256,930) | **259,674** (252,681–276,970) | 1.0293× | +2.93% |
| Small, 1M direct | 5 | 3,864,346 (2,796,733–4,118,056) | 4,654,085 (3,989,340–5,051,679) | 1.2044× | +20.44% |
| Small, 5M direct | 3 | 4,237,913 (4,198,001–4,345,328) | 4,832,753 (4,630,041–4,986,576) | 1.1404× | +14.04% |
| Small, 25M direct | 3 | 2,911,462 (2,898,333–3,942,270) | **5,376,338** (4,550,347–5,873,954) | 1.8466× | +84.66% |
| Small, 1M via Mosquitto plus witness | 3 | 288,609 (275,187–290,714) | 287,035 (286,615–288,421) | 0.9945× | −0.55% |

The direct tram run improved in all five pairs. The old and new builds used 188 and 98 ms of user CPU respectively, a **47.77% reduction**. Kernel CPU was similar at 74 and 73 ms. With Mosquitto, broker CPU rose from 94.3% to 97.3% of one core. The old subscriber already kept this broker busy, so most of the saved CPU did not turn into higher broker throughput. With the extra witness the broker used 99% of a core on both builds. The slight throughput loss there is within the trial spread.

The 25M runs each produced 9,238,896,200 bytes. The fastest completed in 4.256 seconds, and the new median was 4.650 seconds. Median user CPU fell 42.33%. The old wall time varied from 6.34 to 8.63 seconds. The host was busier for this series, and the earlier [capacity study](CAPACITY.md) had measured 3.91M/s for the old build. The observed 84.66% change is specific to these three pairs. It would overstate the improvement on the shorter tests. No run establishes a continuous disk durability limit.

### Memory and storage

| Workload | Old → new median peak tree RSS | Change | Old → new median peak physical footprint |
| --- | ---: | ---: | ---: |
| HSL direct | 2,352 → 2,304 KiB | −2.04% | 1,584 → 1,520 KiB |
| HSL through Mosquitto | 2,368 → 2,304 KiB | −2.70% | 1,600 → 1,520 KiB |
| Small 1M direct | 2,480 → 2,512 KiB | +1.29% | 1,824 → 1,744 KiB |
| Small 5M direct | 2,480 → 2,544 KiB | +2.58% | 1,728 → 1,776 KiB |
| Small 25M direct | 2,480 → 2,528 KiB | +1.94% | 1,824 → 1,760 KiB |

The executable grew by 16 bytes, from 269,097 to 269,113 bytes (+0.006%). Output size changed by 0%. Each client is one native process. RSS is sampled every 50 ms. Physical footprint is the macOS high-water mark. The broker, feeder, test harness and OS file cache are outside the subscriber. There is no renderer, browser or VM. The [release manifest](evidence/perf/package.txt) verifies libSystem linkage and the archive contents.

### Real MQTT workload

The source was [77,428 archived HSL tram messages](limit/data/README.md) on 74,387 topics, © Helsinki Region Transport, 6 October 2026. We replayed the original UTF-8 topics and payloads with reconstructed MQTT 3.1.1 QoS 0 frames. Each client subscribed at QoS 1. The complete file ran uncapped on loopback. The original broker timing was unavailable.

| Through Mosquitto | Median JSON messages/s | Trial range | Median peak RSS |
| --- | ---: | ---: | ---: |
| Stable MQTTX CLI 1.14.1 | 79,182 | 72,903–80,930 | 137,568 KiB |
| Official MQTTX Rust preview | 78,410 | 71,171–80,108 | 8,416 KiB |
| Rust with grouped writes only | 129,336 | 127,528–130,061 | 8,416 KiB |
| Rust with inline specialized writer | 261,866 | 247,671–274,972 | 8,272 KiB |
| Sounding previous | 252,281 | 228,956–256,930 | 2,368 KiB |
| Sounding optimized | **259,674** | 252,681–276,970 | **2,304 KiB** |

The official and diagnostic Rust and Node rows have three trials each. Sounding reached 3.2795× stable and 3.3117× the official Rust preview. The specialized Rust diagnostic and Sounding are within 1% of each other on this broker. Their ranges overlap. The separate binary capture control recorded 882,722 messages/s directly (836,038–996,576). The binary path is unchanged.

For the [timed 40-message check](evidence/limit/fresh-6-timed.json) the same broker served both clients and an independent witness. All received the complete sequence. Nearest-rank p50 / p95 latency from publisher write to complete file record moved from 0.243 / 0.288 ms to 0.242 / 0.308 ms. The p95 increase of 20 µs is below the observer's nominal 100 µs polling interval. This short test does not establish a sparse latency change. See [the timing method](CAPACITY.md#recorded-public-traffic) and [raw latency summary](evidence/perf/timed.txt).

## What caused the Rust gap

The [earlier 2.66× result](CAPACITY.md) compared the previous Sounding build with an experimental buffered Rust build. The official [MQTTX Rust preview](https://github.com/emqx/MQTTX/releases/tag/cli-rs-v0.1.0-preview-rs.1) still flushes each record. This time we reran the previous buffered build and added controls to pinpoint the remaining time. One million small messages, three trials per variant, single direct TCP connection, full JSON to a regular file.

| Rust change | Using the original channel, messages/s | Processing inside the callback, messages/s | Callback completion, ms |
| --- | ---: | ---: | ---: |
| Original Serde formatter | 1,378,751 | 1,746,484 | 572.579 |
| Write pretty JSON into a reusable block | 1,573,322 | 2,030,717 | 492.437 |
| Also borrow validated UTF-8 | 1,623,833 | 2,163,013 | 462.318 |
| Also specialize packet formatting | 2,526,516 | **3,554,898** | **281.302** |
| Separate control writing only topic and payload | 3,431,886 | 6,485,968 | 154.179 |

The original buffered diagnostic repeated at **1,441,234/s** (693.850 ms). The unchanged Blood binary repeated at **3,949,837/s** (253.175 ms), a 2.7406× ratio in this series. The fully modified diagnostic left 28.127 ms of that 440.675 ms difference. It therefore closed **93.62% of the elapsed-time gap**. The remaining ratio to the old Blood executable was 1.1111×. The first Rust rate in the table repeats the buffered policy in the new instrumented code layout. It was 4.34% slower than the previous buffered Rust build. We used it to isolate individual changes within one binary.

1. **The extra queue was expensive.** The original [event handler](https://github.com/emqx/MQTTX/blob/cli-rs-v0.1.0-preview-rs.1/cli-rs/src/client.rs) takes an SDK batch, then awaits a send for each individual event through a 64-slot Tokio channel. The diagnostic sends publications directly to the same output routine in the callback. Connection and subscription events still use the channel. With original formatting this reduced median elapsed time by 152.715 ms. Context switches fell from 147,580 to 2,251, and kernel CPU fell from 432 to 67 ms. Throughput rose 26.67%. With the specialized formatter, bypassing the queue raised throughput 40.70%.
2. **Temporary buffers cost time.** The original [packet formatter](https://github.com/emqx/MQTTX/blob/cli-rs-v0.1.0-preview-rs.1/cli-rs/src/packet.rs) builds a fresh pretty-printed string, then the buffered path copies it into a block. Using the same Serde structures to write directly to that block saved another 80.142 ms inline. Borrowing validated UTF-8 in place of the owned display string saved 30.119 ms.
3. **The general formatter was the biggest remaining cost in that sequence.** Writing the fixed MQTT packet layout directly and reusing 256 preformatted decimal entries saved another 181.016 ms. The control still uses Serde to quote strings and still writes all 369,555,848 bytes. These changes together improved the inline rate by 64.35% over the borrowing variant. This last measurement combines layout and decimal formatting. It does not attribute each saving independently.

These are conditional changes. The channel can overlap network and output activity, so individual percentage improvements cannot be added together. See [all 60 measured trials](evidence/perf/gap.csv) and the [diagnostic patch](perf/probe.patch).

The comparison builds support this finite UTF-8, MQTT 3.1.1, QoS 0 test contract. They flush the final partial block using the known message count. Inline writes can delay the network worker. A normal interactive subscriber must also manage unpredictable termination, slow outputs and protocol progress. The diagnostics are unsuitable for direct deployment.

The plain-output controls preserve every topic, separator, payload and newline. On small messages the previous Blood client with the same minimal output reached 13,861,551/s, versus 6,485,968/s inline in Rust. These figures include socket reads, MQTT, data ownership and writes. They do not isolate parser speed. The smaller output file is why they sit outside the JSON comparison.

## Isolating JSON from I/O

We ran two different tests. Both use the real HSL workload and check the complete output against the independent 483,374,614-byte reference.

**Component test.** The [Blood harness](perf/bench.blood) reads and decodes all rows before timing. It validates the full encoding and records every block boundary on a dry run. During the encoding pass it builds complete records into a reusable buffer, samples one byte per block and clears the buffer without file writes. During the write pass it sends pre-encoded reference bytes to a regular file in exactly the same 7,112 blocks, without any MQTT parsing or JSON construction. The decimal array pass runs alone and is a subset of encoding time. The test rotates the three stages and excludes round zero. Each cell gives the median of three passes in milliseconds.

| Encoder | Complete JSON | Decimal arrays alone | Prebuilt writes only |
| --- | ---: | ---: | ---: |
| [Previous](evidence/perf/pre.log) | 153.556 | 62.457 | 167.567 |
| [Append fields directly and prefill indentation](evidence/perf/direct.log) | 131.068 | **54.402** | 109.151 |
| [Also escape quoted text in one pass, shipped](evidence/perf/scan.log) | **79.408** | 54.808 | 152.180 |
| [Also use a two-digit lookup, rejected](evidence/perf/pairs.log) | 80.742 | 56.380 | 132.906 |

The optimized encoder saved **48.29%** of the isolated formatting time. The biggest measured step was escaping embedded quotes and backslashes in one pass. The write-only loop uses identical bytes, boundaries and code across variants. Its medians varied by 58 ms. This measures normal buffered writes into the OS file cache. It includes any stalls while the kernel frees dirty pages. These timings do not measure fsync or power-loss durability.

**Live direct TCP test.** We also timed the actual JSON formatter and every write syscall inside separate [instrumented copies](perf/instrument.sh) on five alternating passes. The remaining time includes MQTT processing, socket reads, scheduling and observation. The [stage CSV](evidence/perf/stages.csv) records the elapsed time in nanoseconds. Each column uses an independent median, so the displayed numbers need not add up.

| Build | JSON time | In write calls | Remaining | Writes |
| --- | ---: | ---: | ---: | ---: |
| Previous | 181.954 ms | 103.918 ms | 23.414 ms | 7,137 |
| Optimized | 91.204 ms | 161.369 ms | 23.313 ms | 7,131 |

The new encoder took less time in **all five** instrumented pairs. Writes took more elapsed time in all five pairs even though their number and volume were nearly identical. The faster producer spent more time waiting in write calls. Faster submission could expose file-system backpressure, but the tests cannot distinguish that effect from changes in cache state and scheduling. The uninstrumented release builds supply the headline numbers. Their kernel CPU times were nearly equal. The new bottleneck depends on the path. Writes take most of the time in the direct profiling runs, and Mosquitto is near one full CPU core in broker runs.

### Changes shipped

[The new encoder](headless/sub.blood) writes metadata, integers and string data directly into the output block. It copies the escaped topic from the first occurrence. It validates UTF-8 and escapes common JSON payloads without constructing a second string. It uses the standard encoder for short text and control characters. Invalid UTF-8 still yields a null text value and the original octets. The decimal array writer fills the indentation once, writes the needed digits and trims the unused tail. The [tests](headless/tests.blood) cover all 256 byte values, repeated records, malformed UTF-8, control characters, quotes, backslashes and Unicode. The MQTT implementation, bounded binary capture, output contract, sparse flush and desktop code are unchanged.

### Buffer size controls

The [fixed-size write sweep](evidence/perf/io.csv) sent the same complete archive 20 times. Excluding round zero, write medians were 136.350 ms for 64 KiB, 242.608 ms for 128 KiB, 116.207 ms for 256 KiB, 120.009 ms for 1 MiB and 115.100 ms for 68,000 bytes. Results varied widely. A larger call did not reliably save time.

A separate [live series](evidence/perf/size.csv) tested a 256 KiB output threshold on Sounding. It reached 286,779/s versus 269,254/s at 64 KiB, a 6.51% gain across the three medians. Median peak RSS rose **20.14%**, from 2,304 to 2,768 KiB. Peak physical footprint rose from 1,520 to 2,000 KiB. We kept the smaller threshold to preserve the low memory footprint. The 256 KiB control is reproducible with [the staging script](perf/stage.sh).

The same series also tested the residual Rust gap. The pinned FlowSDK 0.8.5 Tokio worker reads at most 4 KiB per call. [A private build](perf/wide.sh) changed only this buffer in the SDK to match Sounding's 16 KiB. The specialized Rust path rose from 2,470,032 to 2,705,511/s on small messages (+9.53%). Median Unix calls fell from 13,034 to 8,696. With HSL it fell from 265,706 to 256,764/s (−3.37%). The original small-message Rust rate ranged from 2.23M to 4.19M/s here, so the evidence supports a smaller role for read size and does not explain all remaining transport costs. The tested changes also affect how work overlaps.

**Variability matters.** This series ran under higher load. On small one-million-message runs, the optimized Blood build spanned 3.12M–7.00M/s and its median was 5.64% below the old build, despite winning two of three pairs. The fastest single complete run in any series was 6,999,664/s for just 143 ms. The HSL direct medians here differed by only 1.87%. The five-pair release series, the separate long series and the CPU measurements help distinguish encoder improvements from volatile file and scheduling times. None of the short peaks should be used as a sustained capacity guarantee.

## Verification and reproduction

All **199 network runs** passed, including warmups. The [Rust controls](evidence/limit/gap.verified.json), [release comparison](evidence/limit/fresh.verified.json), [buffer controls](evidence/limit/size.verified.json) and [long runs](evidence/limit/hold.verified.json) have 73, 74, 44 and 8 verified trials. Of these, 169 are measured bursts, 29 are warmups and one is the timed slice. Each JSON and plain file matched the full independent expected sequence. The [binary checker](limit/check.blood) validated trace content and order. No missing, changed, extra or reordered records were detected. All 100 intentional adjacent duplicates per synthetic million were present. Identical copies cannot be distinguished. The component tests separately compared all 36 full archive passes across five output files against the reference.

The [rebuild](evidence/perf/rebuild.log) matched the shipped executable, both old and new subscribers, the Blood drivers and all instrumented variants byte for byte. Both Rust binaries initially differed in another build directory. They embedded absolute paths into Cargo's registry. Rebuilding the staged sources with the original Cargo location matched both hashes. The separate FlowSDK build emitted two warnings about unused QUIC feature names. All benchmark traffic used plaintext TCP. See [release tests](evidence/perf/tests.log), [AddressSanitizer tests](evidence/perf/sanitizer.log), [source hashes](evidence/perf/sources.sha256), [initial control hashes](evidence/perf/diag.sha256), [release hashes](evidence/perf/release.sha256) and [buffer control hashes](evidence/perf/controls.sha256).

Measurements ran on a 10-core Apple M5 with 24 GiB RAM and macOS 27.2.1, using Blood 0.0.25, Rust 1.94.0, Mosquitto 2.0.22 and Node 26.11.1 for test supervision. The shared advisory lock serializes participating benchmark suites. It cannot make the system idle. Observed one-minute load at trial starts ranged from 3.25 to 5.15 for the Rust tests, 3.85 to 5.39 for the main release series, 4.89 to 6.94 for the buffer controls and 6.60 to 7.70 for the long series. The [raw run files](evidence/limit) include load, client command, file sizes, RSS and timestamps. Use the [capacity methodology](CAPACITY.md#separating-costs) for the observer, clock conversion, broker and witness. Timings start with the sender's first write or original publisher launch, after the subscription is established. Completion means the full expected output is readable, with no fsync.

For the application alone, build with `./build-cli.sh test` and follow [the CLI examples](README.md#headless-subscriber). Run the following commands from mqttx/ in a fresh benchmark copy. Use an Apple silicon Mac, Xcode, Blood, Node and Python 3. Keep ports 28873–28875 available. Start without a .lab directory. Save prior evidence before reusing the same labels. Setup downloads the pinned comparison releases and toolchain. Only loopback is used during the trials.

The steps below recreate the old subscriber in a private directory using [the reverse source patch](perf/before.patch). They leave all subscriber streams on disk. Allow about 160 GB if keeping all of them. To use less space, remove only the generated large trial files in the corresponding .lab/limit/ trial folders after each successful postprocessing step. The largest series uses about 55.5 GB. The repeated component files in .lab/perf/ can be discarded after check-files succeeds. This study kept the inputs, logs, raw metrics and checksums, then released the large temporary outputs.

```sh
./limit/setup.sh
./perf/setup.sh
./perf/wide.sh
./perf/components.sh

python3 lab/locked.py .lab/perf/gap gap >evidence/perf/gap.log 2>&1
./perf/post.sh gap 73

python3 lab/locked.py .lab/perf/match fresh short >evidence/perf/fresh.log 2>&1
./perf/post.sh fresh 74
.lab/perf/stages fresh >evidence/perf/stages.csv 2>evidence/perf/timed.txt

python3 lab/locked.py .lab/perf/read size >evidence/perf/size.log 2>&1
./perf/post.sh size 44

python3 lab/locked.py .lab/perf/match hold long >evidence/perf/hold.log 2>&1
./perf/post.sh hold 8
```

The [gap driver](perf/gap.blood) rotates the controls. The [release driver](perf/match.blood) alternates the two builds and rotates the upstream executables. The [buffer driver](perf/read.blood) repeats the Rust and Blood size tests. The comparison copies, package staging, checks and language exceptions are documented in [DECISIONS.md](DECISIONS.md#json-performance). In a separate disposable source copy, [the earlier harness patch](perf/previous-harness.patch) and [the earlier subscriber patch](perf/before.patch) restore the two changed harness scripts and the old CLI for checking historical digests. Apply each patch with patch -p0 at the project root.
