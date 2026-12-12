import assert from "node:assert/strict";
import { performance } from "node:perf_hooks";
import pkg from "./package.json" with { type: "json" };
import { runSuite } from "./runner.mjs";

const inputs = [
    {
        user: "Ada & Jo",
        room: "<music>",
        members: ["Ada", "Jo", "Lin", "Kai"],
        premium: true,
    },
    {
        user: "Lin 👋",
        room: "general",
        members: ["Mira", "Paz"],
        premium: false,
    },
];
const templates = {
    welcome: {
        tagparse: "Hello {user}, welcome to {room}!",
        handlebars: "Hello {{{user}}}, welcome to {{{room}}}!",
        mustache: "Hello {{{user}}}, welcome to {{{room}}}!",
        eta: "Hello <%~ it.user %>, welcome to <%~ it.room %>!",
        expected: ({ user, room }) => `Hello ${user}, welcome to ${room}!`,
    },
    roster: {
        tagparse: "Roster {each:{members}|[{it}]}",
        handlebars: "Roster {{#each members}}[{{{this}}}]{{/each}}",
        mustache: "Roster {{#members}}[{{{.}}}]{{/members}}",
        eta: "Roster <% for (const member of it.members) { %>[<%~ member %>]<% } %>",
        expected: ({ members }) =>
            `Roster ${members.map((name) => `[${name}]`).join("")}`,
    },
    tier: {
        tagparse: "{user} has {if:{premium}|gold|basic} access.",
        handlebars:
            "{{{user}}} has {{#if premium}}gold{{else}}basic{{/if}} access.",
        mustache:
            "{{{user}}} has {{#premium}}gold{{/premium}}{{^premium}}basic{{/premium}} access.",
        eta: "<%~ it.user %> has <% if (it.premium) { %>gold<% } else { %>basic<% } %> access.",
        expected: ({ user, premium }) =>
            `${user} has ${premium ? "gold" : "basic"} access.`,
    },
};

// Each adapter returns a function from source to a reusable renderer.
// First use includes one render because some engines compile lazily.
async function adapter(engine) {
    switch (engine) {
        case "handlebars": {
            const { default: h } = await import("handlebars");
            return (source) => h.compile(source);
        }
        case "eta": {
            const { Eta } = await import("eta");
            const eta = new Eta();
            return (source) => eta.compile(source).bind(eta);
        }
        case "mustache": {
            const { default: mustache } = await import("mustache");
            const writer = new mustache.Writer();
            return (source) => (data) => writer.render(source, data);
        }
        case "tagparse":
        case "tagparse-baseline":
        case "tagparse-previous": {
            const { Template, builtinTags } =
                engine === "tagparse"
                    ? await import("../dist/esm/index.mjs")
                    : await import(engine);
            return (source) => {
                const tpl = Template.compile(source);
                return (data) =>
                    tpl.render({ variables: data, tags: builtinTags });
            };
        }
        default:
            throw Error("Unknown engine");
    }
}

function quantile(sorted, p) {
    return sorted[Math.ceil(sorted.length * p) - 1];
}

function measure(compile, source, expected) {
    const render = compile(source);
    const outputs = inputs.map(expected);
    for (const [i, input] of inputs.entries())
        assert.equal(render(input), outputs[i]);

    // Unique literal suffixes avoid cache hits, including generated code caches.
    const first = [];
    for (let i = -100; i < 500; i++) {
        const suffix = String(i + 100).padStart(4, "0");
        const unique = source + suffix;
        const start = performance.now();
        const result = compile(unique)(inputs[i & 1]);
        const elapsed = performance.now() - start;
        assert.equal(result, outputs[i & 1] + suffix);
        if (i >= 0) first.push(elapsed * 1000);
    }
    first.sort((a, b) => a - b);
    for (let i = 0; i < 20000; i++) render(inputs[i & 1]);

    // Measure throughput in batches, separate from per-call latency sampling.
    const rates = [];
    const count = 50000;
    for (let batch = 0; batch < 7; batch++) {
        let checksum = 0;
        const start = performance.now();
        for (let i = 0; i < count; i++)
            checksum += render(inputs[i & 1]).length;
        rates.push((count * 1000) / (performance.now() - start));
        assert.equal(
            checksum,
            ((outputs[0].length + outputs[1].length) * count) / 2,
        );
    }
    rates.sort((a, b) => a - b);
    const times = new Float64Array(100000);
    for (let i = 0; i < times.length; i++) {
        const start = performance.now();
        const output = render(inputs[i & 1]);
        times[i] = (performance.now() - start) * 1000;
        assert.equal(output, outputs[i & 1]);
    }
    times.sort();
    return {
        firstUseUs: quantile(first, 0.5),
        rendersPerSec: quantile(rates, 0.5),
        p50Us: quantile(times, 0.5),
        p95Us: quantile(times, 0.95),
        p99Us: quantile(times, 0.99),
    };
}

const focus = process.argv.includes("--focus");
const [engine, scenario] = process.argv
    .slice(2)
    .filter((arg) => arg !== "--focus");
if (engine && engine !== "--json") {
    const test = templates[scenario];
    const source =
        engine === "tagparse-baseline" || engine === "tagparse-previous"
            ? test.tagparse
            : test[engine];
    console.log(
        JSON.stringify(measure(await adapter(engine), source, test.expected)),
    );
} else {
    runSuite(
        import.meta.url,
        focus
            ? ["tagparse", "tagparse-previous", "eta"]
            : ["tagparse", ...Object.keys(pkg.dependencies)],
        Object.keys(templates),
        6,
    );
}
