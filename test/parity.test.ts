import { describe, expect, it } from "vitest";
import { builtinTags, Template } from "../src/index.js";

let seed = 1;
const mulberry32 = (n: number) => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) % n;
};
const pick = <T>(items: readonly T[]): T =>
    items[mulberry32(items.length)] as T;

const names = ["a", "b", "list"];
const texts = ["", "x", "a,b", " ", "0", "no", "true", "|"];
const bodies = ["{it}", "[{it}]", "<{it}>", "x{it}y", "{it}{it}", "{idx}:{it}"];

function tag(): string {
    const variable = `{${pick(names)}}`;
    const name = pick(["if", "unless", "each"]);
    if (name === "each")
        return `{each:${variable}|${pick(bodies)}${pick(["", "|, ", "|{b}"])}}`;
    const otherwise = pick(["", `|${pick(texts)}`, "|{b}"]);
    return `{${name}:${variable}|${pick(texts)}${otherwise}}`;
}

function source(): string {
    return (
        pick(["", "Hi ", "x"]) +
        pick(["", "{a}", "{b}"]) +
        pick(["", " "]) +
        pick([tag(), tag(), "{a}{b}"]) +
        pick(["", "!", tag()])
    );
}

function value(depth = 0): unknown {
    const kind = mulberry32(10);
    if (kind < 4 || depth > 2)
        return pick([
            "x",
            "",
            "a, b",
            0,
            -0,
            1.5,
            Number.NaN,
            true,
            false,
            null,
            undefined,
            10n,
            "no",
            "[1,2]",
            "@everyone",
            "@every",
            "@",
            "@1",
            "<@1>",
            "x@,here",
        ]);
    if (kind < 8) {
        const list: unknown[] = [];
        for (let i = mulberry32(5); i > 0; i--) list.push(value(depth + 1));
        if (mulberry32(6) === 0) list.length += 2;
        return list;
    }
    if (kind === 8) return { key: value(depth + 1) };
    return new Date(0);
}

describe("synchronous fast paths", () => {
    it("render what the asynchronous built-in handlers render", async () => {
        for (let i = 0; i < 3000; i++) {
            const template = Template.compile(source());
            const options = {
                tags: builtinTags,
                variables: { a: value(), b: value(), list: value() },
            };
            expect(
                template.render(options),
                `${template.source} ${String(options.variables.list)}`,
            ).toBe(await template.renderAsync(options));
        }
    });
});
