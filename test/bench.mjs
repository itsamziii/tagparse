import assert from "node:assert/strict";
import { cpus } from "node:os";
import { builtinTags, Template } from "tagparse";

const warmups = 2;
const samples = 7;

function median(values) {
    const ordered = [...values].sort((a, b) => a - b);
    return ordered[Math.floor(ordered.length / 2)];
}

console.log(
    `Node ${process.version} • ${process.platform} ${process.arch} • ${cpus()[0]?.model ?? "unknown CPU"}`,
);
console.log(`Median of ${samples} samples after ${warmups} warm-ups per case`);

// ASCII only. Pad incomplete blocks with spaces so every tag is closed.
const block =
    "Hello {user}, balance: {balance}. Tier: {if:{premium}|gold|free}. ";
const options = {
    variables: { user: "Alice", balance: "100", premium: "true" },
    tags: builtinTags,
    // The largest inputs render past the default output cap.
    maxOutputLength: Number.POSITIVE_INFINITY,
};

console.log("\nInput bytes   Compile (ms)   Render (ms)");
for (const size of [1_000, 10_000, 50_000, 100_000, 500_000]) {
    const count = Math.floor(size / block.length);
    const input = block.repeat(count).padEnd(size);
    const expected =
        "Hello Alice, balance: 100. Tier: gold. ".repeat(count) +
        " ".repeat(size % block.length);
    assert.equal(Buffer.byteLength(input), size);

    const compile = [];
    const render = [];
    for (let i = -warmups; i < samples; i++) {
        const start = performance.now();
        const template = Template.compile(input);
        const compiled = performance.now();
        const output = template.render(options);
        const rendered = performance.now();
        assert.equal(template.hasErrors, false);
        assert.equal(output, expected);
        if (i >= 0) {
            compile.push(compiled - start);
            render.push(rendered - compiled);
        }
    }
    console.log(
        String(size).padStart(11),
        median(compile).toFixed(3).padStart(14),
        median(render).toFixed(3).padStart(13),
    );
}

const greeting = Template.compile("{if:{premium}|⭐ {upper:{user}}|{user}}");
const basic = { variables: { user: "Alice", premium: "" }, tags: builtinTags };
assert.equal(greeting.hasErrors, false);
assert.equal(greeting.render(options), "⭐ ALICE");
assert.equal(greeting.render(basic), "Alice");

const batch = 100_000;
const durations = [];
for (let i = -warmups; i < samples; i++) {
    let length = 0;
    const start = performance.now();
    for (let j = 0; j < batch; j++) {
        length += greeting.render(j % 2 === 0 ? options : basic).length;
    }
    const elapsed = performance.now() - start;
    assert.equal(length, (batch / 2) * ("⭐ ALICE".length + "Alice".length));
    if (i >= 0) durations.push(elapsed);
}
const duration = median(durations);
console.log(
    `\nPrecompiled greeting: ${batch} renders in ${duration.toFixed(1)} ms (${Math.round((batch * 1000) / duration)} renders/s)`,
);
