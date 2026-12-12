// Deterministic differential test for token spans, parse results and recovery.
import assert from "node:assert/strict";
import * as baseline from "tagparse-baseline";
import * as candidate from "../dist/esm/index.mjs";

let seed = 12345;
function pick(items) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return items[Math.floor((seed / 2 ** 32) * items.length)];
}
for (const [tagStart, tagEnd] of [
    ["{", "}"],
    ["{{", "}}"],
    ["🌱[", "]🌱"],
    ["<%", "%>"],
]) {
    const parts = [
        tagStart,
        tagEnd,
        ":",
        "|",
        "\\",
        "\n",
        "abc",
        "🌱",
        "\ud800",
        "\udc00",
        "user",
        "upper",
        "  ",
        "",
        "👋",
        `${tagStart}user${tagEnd}`,
    ];
    for (let n = 0; n < 2500; n++) {
        const input = Array.from({ length: n % 32 }, () => pick(parts)).join(
            "",
        );
        const options = { tagStart, tagEnd };
        assert.deepEqual(
            [...new candidate.Lexer(input, options)],
            [...new baseline.Lexer(input, options)],
        );
        assert.deepEqual(
            candidate.parse(input, options),
            baseline.parse(input, options),
        );
    }
}
console.log("10,000 token streams and parse results match tagparse 2.0.3.");
