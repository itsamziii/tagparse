import assert from "node:assert/strict";
import { PerformanceObserver, performance } from "node:perf_hooks";
import { setImmediate } from "node:timers/promises";
import { runSuite } from "./runner.mjs";

const cases = {
    large: { count: 10, warmups: 2 },
    depth1: { count: 5000, warmups: 500 },
    depth8: { count: 5000, warmups: 500 },
    depth32: { count: 5000, warmups: 500 },
};

function fixture(scenario) {
    if (scenario === "large") {
        const block =
            "Hello {user}, balance: {balance}. Tier: {if:{premium}|gold|free}. ";
        const size = 500000;
        const repeats = Math.floor(size / block.length);
        return {
            source: block.repeat(repeats).padEnd(size),
            expected:
                "Hello Alice, balance: 100. Tier: gold. ".repeat(repeats) +
                " ".repeat(size % block.length),
        };
    }
    const depth = Number(scenario.slice(5));
    return {
        source: `${"{upper:".repeat(depth)}{user}${"}".repeat(depth)}`,
        expected: "ALICE",
    };
}

async function profile(engine, scenario) {
    const { Template, builtinTags } =
        engine === "tagparse"
            ? await import("../dist/esm/index.mjs")
            : await import("tagparse-baseline");
    const { source, expected } = fixture(scenario);
    const options = {
        variables: { user: "Alice", balance: "100", premium: "true" },
        tags: builtinTags,
    };
    const { count, warmups } = cases[scenario];
    const compile = [],
        render = [];
    const gc = [];
    const observer = new PerformanceObserver((list) =>
        gc.push(...list.getEntries()),
    );
    observer.observe({ entryTypes: ["gc"] });
    for (let i = 0; i < warmups; i++)
        assert.equal(Template.compile(source).render(options), expected);
    global.gc();
    const start = performance.now();
    for (let i = 0; i < count; i++) {
        const t0 = performance.now();
        const template = Template.compile(source);
        const t1 = performance.now();
        const output = template.render(options);
        const t2 = performance.now();
        assert.equal(template.hasErrors, false);
        assert.equal(output, expected);
        compile.push(t1 - t0);
        render.push(t2 - t1);
    }
    const end = performance.now();
    const peakMiB = process.resourceUsage().maxRSS / 1024;
    // GC events are delivered asynchronously. Exclude warm-up and forced GC.
    await setImmediate();
    await setImmediate();
    gc.push(...observer.takeRecords());
    observer.disconnect();
    const events = gc.filter((e) => e.startTime >= start && e.startTime < end);
    const median = (values) => {
        values.sort((a, b) => a - b);
        return (values[count / 2 - 1] + values[count / 2]) / 2;
    };
    return {
        compileUs: median(compile) * 1000,
        renderUs: median(render) * 1000,
        peakMiB,
        gcCount: events.length,
        gcMs: events.reduce((sum, e) => sum + e.duration, 0),
    };
}

const [engine, scenario] = process.argv.slice(2);
if (engine && engine !== "--json") {
    console.log(JSON.stringify(await profile(engine, scenario)));
} else {
    runSuite(
        import.meta.url,
        ["tagparse", "tagparse-baseline"],
        Object.keys(cases),
        4,
        ["--expose-gc"],
    );
}
