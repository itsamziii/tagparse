# Benchmark run on December 12, 2026

[Source at measurement](https://github.com/itsamziii/tagparse/commit/8718cbc2b14c278fa5559cbbbf9cf2ac0e245475) · [Method and commands](../README.md) · [All comparison runs](compare.csv) · [All profiling runs](profile.csv)

Node.js v24.22.3 on linux x64, AMD EPYC 7763 64-Core Processor. This run used a shared cloud environment. CPU availability, scheduling, garbage collection and timer overhead can change the results. Small differences or overlapping ranges are weak evidence of a performance change.

## What stood out

- The candidate compiled the 500,000-byte input in 70.6 ms versus 190.5 ms for 2.0.3. Peak process memory fell from 485 to 357 MiB. Rendering that input took 11.1 ms versus 9.7 ms.
- At depth 32, compilation took 10.2 µs versus 15.3 µs. Rendering was similar at about 3.5 µs.
- Eta had the highest repeated throughput on all three small templates. The candidate had the lowest median first-use time for welcome and tier. Mustache had the lowest for roster.
- Roster p99 fell from 61.7 to 11.7 µs. Tagparse still trailed all three other engines in repeated roster throughput. Its loop processes array variables through a JSON string and builds a local scope per item. Repeated tier throughput was similar to 2.0.3.

## Plain-text templates

Each row summarizes five isolated processes. First use includes compilation and one render of a distinct template in a warmed engine. Throughput measures repeated renders per second. The range shows the lowest and highest process rates. The percentile columns show median per-process render latencies in microseconds.

| Case    | Engine             | First use (µs) | Renders/s | Range (millions/s) | p50 (µs) | p95 (µs) | p99 (µs) |
| ------- | ------------------ | -------------: | --------: | -----------------: | -------: | -------: | -------: |
| welcome | tagparse candidate |           8.07 | 3,676,866 |          2.44–4.84 |    0.190 |    0.391 |    0.532 |
| welcome | Eta 4.6.1          |         104.78 | 7,774,379 |          5.82–9.78 |    0.090 |    0.270 |    0.351 |
| welcome | Handlebars 4.7.10  |         344.57 |   582,779 |          0.40–0.69 |    0.902 |    1.804 |    3.115 |
| welcome | Mustache 4.2.0     |           9.95 | 1,328,279 |          1.22–1.58 |    0.531 |    1.042 |    1.553 |
| welcome | tagparse 2.0.3     |          11.82 | 2,967,896 |          2.41–4.08 |    0.200 |    0.421 |    0.612 |
| roster  | tagparse candidate |          15.13 |   262,339 |          0.20–0.30 |    2.294 |    3.186 |   11.691 |
| roster  | Eta 4.6.1          |         126.56 | 5,854,009 |          3.47–6.29 |    0.110 |    0.310 |    0.381 |
| roster  | Handlebars 4.7.10  |         350.49 |   540,034 |          0.48–0.63 |    1.202 |    2.004 |    4.278 |
| roster  | Mustache 4.2.0     |          10.54 | 1,264,309 |          1.19–1.52 |    0.572 |    1.072 |    1.523 |
| roster  | tagparse 2.0.3     |          12.90 |   200,307 |          0.18–0.23 |    3.627 |    5.350 |   61.726 |
| tier    | tagparse candidate |           8.12 | 1,658,190 |          0.87–2.40 |    0.390 |    0.752 |    1.022 |
| tier    | Eta 4.6.1          |         104.86 | 6,929,957 |          5.80–7.51 |    0.091 |    0.271 |    0.341 |
| tier    | Handlebars 4.7.10  |         442.56 |   424,559 |          0.36–0.55 |    1.203 |    2.083 |    4.428 |
| tier    | Mustache 4.2.0     |          13.53 |   904,136 |          0.79–1.32 |    0.642 |    0.942 |    1.623 |
| tier    | tagparse 2.0.3     |          16.43 | 1,643,971 |          1.45–1.92 |    0.381 |    0.751 |    1.102 |

## Compiler and memory

Each row summarizes four isolated processes. Peak RSS includes Node.js and the test harness. GC time is total observed collection duration during a measured loop. Compare within a case because iteration counts vary by case. The large case uses 500,000 bytes. Depth counts nested uppercase tags.

| Case    | Engine             | Compile (µs) | Render (µs) | Peak RSS (MiB) | GC events | GC time (ms) |
| ------- | ------------------ | -----------: | ----------: | -------------: | --------: | -----------: |
| large   | tagparse candidate |    70,586.74 |   11,090.42 |          357.4 |        10 |       314.18 |
| large   | tagparse 2.0.3     |   190,502.38 |    9,671.65 |          485.1 |        12 |       357.98 |
| depth1  | tagparse candidate |         2.34 |        1.14 |           45.4 |        18 |         5.87 |
| depth1  | tagparse 2.0.3     |         4.05 |        0.82 |           46.2 |      21.5 |        10.73 |
| depth8  | tagparse candidate |         5.60 |        2.28 |           45.1 |      47.5 |        23.68 |
| depth8  | tagparse 2.0.3     |         7.04 |        1.98 |           44.5 |      54.5 |        24.83 |
| depth32 | tagparse candidate |        10.24 |        3.51 |           48.3 |        93 |        34.07 |
| depth32 | tagparse 2.0.3     |        15.32 |        3.49 |           48.9 |     102.5 |        48.20 |
