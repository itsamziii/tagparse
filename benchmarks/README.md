# Measuring tagparse

[View a measured run and all process results](results/README.md)

Use the same Node.js version, machine and power settings for both revisions. Close other CPU-intensive jobs. From the repository root, with Node.js 24.11+ and pnpm 10.33.2, run the following commands in order.

```sh
pnpm install --frozen-lockfile
npm ci --prefix benchmarks --ignore-scripts
pnpm run build
node benchmarks/compatibility.mjs
node benchmarks/render-compatibility.mjs
node benchmarks/list-compatibility.mjs
node benchmarks/profile.mjs
node benchmarks/compare.mjs
```

The local engine is the built ESM package. Rebuild after changing the source. The isolated npm lockfile pins tagparse 2.0.3 and 2.1.0, Eta 4.6.1, Handlebars 4.7.10 and Mustache 4.2.0. These packages are only needed for the benchmark suite. The compatibility check compares tokens, positions, trees and diagnostics for 10,000 seeded inputs against 2.0.3.

The render check compares the current build with npm 2.1.0 on 20,000 generated templates, each reused with three input records. It checks diagnostics, exact output and nesting limits. Use `SEED=12345 node benchmarks/render-compatibility.mjs` to change the default seed of 210032.

The list check compares 10,000 mixed arrays with npm 2.1.0, including getters, custom JSON serialization, cycles, sparse slots and mutations during rendering. It compares both output and the order of observable reads.

Use `node benchmarks/compare.mjs --focus --json` for the local build, npm 2.1.0 and Eta only. The default comparison also includes npm 2.0.3, Handlebars and Mustache.

Append `--json` to either measurement command to keep the environment, median summary and every process result. Each engine and scenario runs in a separate process. The runner changes which engine starts each round and runs one process at a time.

## Compilation and memory

[profile.mjs](profile.mjs) runs four rounds for the local build and 2.0.3. Each operation compiles a template and renders it once. It checks the text and diagnostics outside the timed intervals.

- **Large** repeats a message with variables and a conditional, padded with spaces to exactly 500,000 ASCII bytes. Each process performs two warm-ups and ten measured operations.
- **Nesting** wraps a variable in 1, 8 or 32 uppercase tags. Each process performs 500 warm-ups and 5,000 measured operations.

Compile and render times are medians in microseconds. Peak RSS in MiB is the process high-water mark including Node.js, warm-up and the test harness. It does not measure total allocated bytes. GC counts and durations in milliseconds cover the measured loop, including result checks. A forced collection happens before the loop. GC timings can overlap other work and vary with heap pressure.

## Cross-engine comparison

[compare.mjs](compare.mjs) measures three plain-text workloads. Each uses two alternating input records and checks the exact output. The welcome message interpolates two values including HTML-sensitive characters and emoji. The tier message selects between two branches. The roster formats arrays of two and four names.

All engines receive the same records and produce unescaped text. Handlebars and Mustache use triple braces. Eta uses raw interpolation and a JavaScript loop. Tagparse registers its built-in tags. Mustache uses its writer cache, while the other engines reuse compiled templates. Each engine pays for the work its API requires, including tagparse's array conversion.

- **First use** covers preparing a fresh template and rendering it once. Each process warms up on 100 distinct sources, then measures 500 more with unique four-digit suffixes to avoid cache hits. Includes lazy compilation. Excludes imports and process startup.
- **Throughput** uses a single reusable template with 20,000 warm-up renders, then seven batches of 50,000 calls. A length checksum consumes the output. The reported rate is the median batch rate.
- **Latency** times 100,000 additional individual calls, checking output after each timer stops. The p50, p95 and p99 values use nearest ranks in microseconds. Timer overhead matters for sub-microsecond calls.

The summary reports the median of six process results per engine and workload. The latency percentiles describe synchronous calls under continuous single-threaded load. They exclude queueing, network requests, Discord delivery and concurrent users. Results depend on the chosen syntax, engine features and hardware. Use representative templates before choosing a library.

## Scaling and sustained rendering

Run these separately from the main comparison to avoid CPU contention.

```sh
node benchmarks/scale.mjs --json > scale.json
node benchmarks/objects.mjs --json > objects.json
node benchmarks/load.mjs --json > load.json
```

All three commands compare the local build with Tagparse 2.1.0 and Eta 4.6.1. They rotate engine order for six rounds with one process per engine per scenario. The runner checks exact output before timing. Timed calls include UTF-8 byte counting, with byte totals verified after timing.

- The scaling run alternates two emoji rosters of 2, 10 or 100 strings. Each batch renders 200,000 total items. Each process reports the median of five measured batches after two warm-ups.
- The object run formats five plain objects with 10 or 50 numeric fields as `[{it}]` items separated by commas. Each batch renders 20,000 lists. Each process reports the median of five measured batches after two warm-ups.
- The load run renders a welcome, a conditional and a comma-separated roster for each of 2,048 records with 0–20 members. Each process warms up for ten passes and measures 180 passes, or 1,105,920 renders. One rate covers the entire timed interval, including garbage collection.

Divide Eta's median renders per second by the local median to get the relative time per render. A ratio below 2 means the local build sustained more than half of Eta's throughput. This comparison covers repeated synchronous rendering on these inputs. First use, tail latencies, asynchronous calls, custom handlers and nested templates are separate questions.

On runtimes with Node's `process.getBuiltinModule("node:util").types.isProxy`, simple built-in rosters can read ordinary arrays directly. Runtimes without this API, including Node 18, retain normal array serialization. Use the same Node version for both engines.

Direct reading covers strings, numbers, booleans and empty values. A list that contains an object, array or other complex value goes through `JSON.stringify` as in 2.1.0, so the object run shows a smaller gain than the string rosters. A list that defines an element with a getter before its first complex value keeps reading that getter once, so its remaining items go through a slower proxy path. A getter that redefines its own element with a different value is the one exception: the JSON path sees the new value, while 2.1.0 used the value the getter returned.
