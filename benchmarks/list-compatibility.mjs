import assert from "node:assert/strict";
import * as old from "tagparse-previous";
import * as next from "../dist/esm/index.mjs";

const sources = [
    "Team {each:{x}|{it}}",
    "{who} {each:{x}|🔹{it}🏁|, }.",
    "{each:{x}|<{it}>| / }",
    "{each:{x}|{it}!|🥇}",
];
const engines = [old, next].map((lib) =>
    sources.map((s) => {
        const tpl = lib.Template.compile(s);
        return (variables) => tpl.render({ variables, tags: lib.builtinTags });
    }),
);
function exercise(fn, seed) {
    let state = seed;
    function pick(n) {
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
        return Math.floor((state * n) / 2 ** 32);
    }
    const trace = [];
    const values = [
        "",
        "α",
        "{it}",
        true,
        null,
        false,
        NaN,
        Infinity,
        undefined,
        Symbol(),
        -0,
        -9,
        0.2,
        "a,b",
        -Infinity,
        "\ud800",
        new Date(4321),
        ["a", 3],
        { q: 3 },
        2n,
    ];
    const list = [];
    const length = pick(24);
    for (let i = 0; i < length; i++) {
        const mode = pick(33);
        const v = values[pick(values.length)];
        Object.defineProperty(list, i, {
            configurable: true,
            get() {
                trace.push(`read${i}`);
                if (mode === 0) throw Error("index");
                if (mode === 1) return list;
                if (mode === 2) return { list };
                if (mode === 3) list.length = i + 1;
                if (mode === 4) list.push(123);
                if (mode === 5)
                    return {
                        toJSON(k) {
                            trace.push(`json${k}`);
                            return k;
                        },
                    };
                if (mode === 6)
                    return {
                        toJSON(k) {
                            trace.push(`boom${k}`);
                            throw Error("json");
                        },
                    };
                if (mode === 7)
                    return {
                        toJSON(k) {
                            trace.push(`cycle${k}`);
                            return list;
                        },
                    };
                if (mode === 8)
                    return {
                        toJSON(k) {
                            trace.push(`edit${k}`);
                            delete list[i + 1];
                            return v;
                        },
                    };
                if (mode === 9)
                    return {
                        toJSON(k) {
                            trace.push(`data${k}`);
                            return { v };
                        },
                    };
                if (mode === 10)
                    return Object.assign(() => {}, {
                        toJSON(key) {
                            trace.push(`fn${key}`);
                            return key;
                        },
                    });
                return v;
            },
        });
    }
    const value = fn({
        who: "Kai",
        get x() {
            trace.push("list");
            return list;
        },
    });
    return { value, trace };
}
for (let i = 0; i < 10000; i++) {
    const j = i % sources.length;
    assert.deepEqual(
        exercise(engines[1][j], i),
        exercise(engines[0][j], i),
        `seed ${i}`,
    );
}
console.log(
    process.version,
    "10,000 mixed lists matched, including getter and serialization order",
);
