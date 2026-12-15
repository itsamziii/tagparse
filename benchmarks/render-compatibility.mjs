// Compare the built renderer with the published release on identical inputs.
import assert from "node:assert/strict";
import * as previous from "tagparse-previous";
import * as candidate from "../dist/esm/index.mjs";

const seed = Number(process.env.SEED ?? 210032);
assert(Number.isSafeInteger(seed) && seed >= 0 && seed < 2 ** 32);
let state = seed;
function pick(a) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return a[Math.floor((state * a.length) / 2 ** 32)];
}

let templates = 0;
let renders = 0;
let depthErrors = 0;
function check(source, rows) {
    const context = JSON.stringify({ seed, template: templates, source });
    templates++;
    const old = previous.Template.compile(source);
    const next = candidate.Template.compile(source);
    assert.deepEqual(next.diagnostics, old.diagnostics, context);
    for (const variables of rows) {
        const expected = old.render({ variables, tags: previous.builtinTags });
        const actual = next.render({ variables, tags: candidate.builtinTags });
        assert.equal(actual, expected, `${context} render ${renders}`);
        renders++;
    }
}
const text = [
    "",
    "[",
    "]",
    " ",
    ":",
    ">",
    "<",
    "α",
    "à",
    "\n",
    "\r\n",
    "\x00",
    "a,b",
    "👩🏽‍🚀",
    "\ud800",
    "\udc00",
    "e\u0301",
    "字",
    "\u200b",
    "\u2028",
    "\\|",
    "\\{",
    "\\}",
    "\\\\",
];
const values = [
    ...text,
    "|",
    "{it}",
    "{if:{pro}|bad}",
    "\\",
    ' " ',
    "\t",
    '["a","b"]',
    "<@42>",
];
const bools = [
    true,
    false,
    "yes",
    "no",
    " No ",
    "\tfalse\n",
    "0",
    "00",
    "null",
    "UNDEFINED",
    "",
    " ",
    "🌱",
    "true",
];
const loop = "{each:{names}|[{it}]|, }";

const extended = [
    "{each:{names}|{idx1}:{it}:{last}| / }",
    "{each:{names}|{it}{it}}",
    "{if:{pro}|{name}|{each:{names}|{it}|,}}",
    "{each:{names}|{each:{inner}|{idx}:{it}|/}{it}|!}",
    "{unless:{pro}|N|Y}",
    "{upper:{name}}",
    "{each:{names}|{it}|{sep}}",
    "{each:{names}|{if:{first}|{it}|...}}",
    "{if:{pro}|yes|no|invalid}",
    "{each:{names}}",
    "{unknown:{name}}",
    "{bad|tag}",
    "{unclosed",
    "{if:{pro}|{missing}|{name}}",
    "{name}{name}",
    "{each:{names}|{it}|{name}}",
    "{if:{missing}|1|2}",
];
function word() {
    return pick(text) + pick(text);
}
function part() {
    const kind = pick([0, 1, 2, 3, 4]);
    if (kind === 0) return "{name}";
    if (kind === 1 || kind === 2)
        return `{if:{pro}|${word()}${pick(["", `|${word()}`])}}`;
    return (
        "{each:{names}|" +
        word() +
        "{it}" +
        word() +
        pick(["", `|${word()}`]) +
        "}"
    );
}
function row() {
    return {
        name: pick(values),
        names: Array.from({ length: pick([0, 1, 2, 3, 5, 10]) }, () =>
            pick(values),
        ),
        pro: pick(bools),
        sep: pick(values),
        inner: ["α", "β"],
    };
}
function mixed() {
    return {
        name: pick([null, 0, 1, false, { k: "v" }, []]),
        names: pick([
            [],
            [1, "a"],
            [null],
            true,
            null,
            "x,y",
            '[" a ","b"]',
            "[bad]",
            [{ x: 2 }],
            ["x", false],
            ["a", []],
        ]),
        pro: pick([0, 1, null, [], {}]),
    };
}

for (const n of [31, 32, 33, 64]) {
    const source = `${"{if:1|".repeat(n)}ok${"}".repeat(n)}`;
    if (n <= 32) check(source, [{}]);
    else {
        for (const lib of [previous, candidate])
            assert.throws(
                () => lib.Template.compile(source),
                lib.MaxDepthError,
            );
        depthErrors++;
    }
}
for (let i = 0; i < 20000; i++) {
    let s = word() + part() + word();
    switch (i % 5) {
        case 0:
            s += part() + word() + part();
            break;
        case 1:
            s += pick(extended);
            break;
        case 2:
            s += Array.from({ length: i % 21 }, () =>
                pick(["{", "}", "|", ":", "\\", "a", "\ud800", "{name}", "🌱"]),
            ).join("");
            break;
        case 3:
            s += loop;
            break;
        case 4:
            s += "{if:{pro}|a|b}";
            break;
    }
    check(s, [row(), i % 7 ? mixed() : {}, row()]);
}

console.log({ node: process.version, seed, templates, renders, depthErrors });
