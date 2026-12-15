// Follow-up: force UTF-8 byte counting rather than only checking string length.
import { strict as assert } from "node:assert";
import { performance } from "node:perf_hooks";
import { runSuite } from "./runner.mjs";

const [engine, size] = process.argv.slice(2);
if (!engine || engine === "--json") {
    runSuite(
        import.meta.url,
        ["tagparse", "tagparse-previous", "eta"],
        ["2", "10", "100"],
        6,
    );
} else {
    const source = "Roster {each:{members}|[{it}]}";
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
                "Roster <% for (const member of it.members) { %>[<%~ member %>]<% } %>",
            )
            .bind(eta);
    }
    const inputs = ["Mira", "Kai"].map((name) => ({
        members: Array.from(
            { length: Number(size) },
            (_, i) => `${name} 🎉 ${i}`,
        ),
    }));
    const expected = inputs.map(
        ({ members }) => `Roster ${members.map((m) => `[${m}]`).join("")}`,
    );
    for (const [i, input] of inputs.entries())
        assert.equal(render(input), expected[i]);
    const count = 200000 / Number(size);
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
