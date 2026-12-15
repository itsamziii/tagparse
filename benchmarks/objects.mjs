import { strict as assert } from "node:assert";
import { performance } from "node:perf_hooks";
import { runSuite } from "./runner.mjs";

const [engine, fields] = process.argv.slice(2);
if (!engine || engine === "--json") {
    runSuite(
        import.meta.url,
        ["tagparse", "tagparse-previous", "eta"],
        ["10", "50"],
        6,
    );
} else {
    const source = "{each:{x}|[{it}]|, }";
    let render;
    if (engine !== "eta") {
        const { Template, builtinTags } =
            engine === "tagparse"
                ? await import("../dist/esm/index.mjs")
                : await import("tagparse-previous");
        const tpl = Template.compile(source);
        render = (data) => tpl.render({ variables: data, tags: builtinTags });
    } else {
        const { Eta } = await import("eta");
        const eta = new Eta();
        render = eta
            .compile(
                '<%~ it.x.map((o) => "[" + JSON.stringify(o) + "]").join(", ") %>',
            )
            .bind(eta);
    }
    const inputs = [0, 1].map((seed) => ({
        x: Array.from({ length: 5 }, (_, row) =>
            Object.fromEntries(
                Array.from({ length: Number(fields) }, (_, i) => [
                    `f${i}`,
                    seed * 1000 + row * 100 + i,
                ]),
            ),
        ),
    }));
    const expected = inputs.map(({ x }) =>
        x.map((o) => `[${JSON.stringify(o)}]`).join(", "),
    );
    for (const [i, input] of inputs.entries())
        assert.equal(render(input), expected[i]);
    const count = 20000;
    const rates = [];
    for (let batch = -2; batch < 5; batch++) {
        let bytes = 0;
        const start = performance.now();
        for (let i = 0; i < count; i++)
            bytes += Buffer.byteLength(render(inputs[i & 1]));
        const elapsed = performance.now() - start;
        assert.equal(
            bytes,
            (count / 2) *
                (Buffer.byteLength(expected[0]) +
                    Buffer.byteLength(expected[1])),
        );
        if (batch >= 0) rates.push((count * 1000) / elapsed);
    }
    console.log(
        JSON.stringify({ rendersPerSec: rates.sort((a, b) => a - b)[2] }),
    );
}
