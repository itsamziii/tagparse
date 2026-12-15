// Reuse different templates in one process with a much larger working set.
import assert from "node:assert/strict";
import { performance } from "node:perf_hooks";
import { runSuite } from "./runner.mjs";

const templates = [
    {
        tagparse: "Hello {user}, welcome to {room}!",
        eta: "Hello <%~ it.user %>, welcome to <%~ it.room %>!",
        output: ({ user, room }) => `Hello ${user}, welcome to ${room}!`,
    },
    {
        tagparse: "{user} has {if:{premium}|gold|basic} access.",
        eta: "<%~ it.user %> has <% if(it.premium){ %>gold<% } else { %>basic<% } %> access.",
        output: ({ user, premium }) =>
            `${user} has ${premium ? "gold" : "basic"} access.`,
    },
    {
        tagparse: "Roster {each:{members}|[{it}]|, }",
        eta: "Roster <% for(let i=0;i<it.members.length;i++){ if(i){ %>, <% } %>[<%~ it.members[i] %>]<% } %>",
        output: ({ members }) =>
            `Roster ${members.map((name) => `[${name}]`).join(", ")}`,
    },
];

async function compile(engine) {
    if (engine === "eta") {
        const { Eta } = await import("eta");
        const eta = new Eta();
        return templates.map((t) => eta.compile(t.eta).bind(eta));
    }
    const { Template, builtinTags } =
        engine === "tagparse"
            ? await import("../dist/esm/index.mjs")
            : await import("tagparse-previous");
    return templates.map((t) => {
        const tpl = Template.compile(t.tagparse);
        return (variables) => tpl.render({ variables, tags: builtinTags });
    });
}

function measure(renderers) {
    const names = [
        "A & B",
        "🌿",
        "<music>",
        "Mira",
        "🎉 Jo",
        "名字",
        "e\u0301",
        "{it}",
    ];
    const records = Array.from({ length: 2048 }, (_, i) => ({
        user: `${names[i % names.length]} ${i}`,
        room: `room-${i % 53}`,
        premium: i % 2 === 1,
        members: Array.from(
            { length: i % 21 },
            (_, j) => `${names[(i + j) % names.length]} ${i + j}`,
        ),
    }));
    let expected = 0;
    for (const row of records) {
        for (const [i, render] of renderers.entries()) {
            const text = templates[i].output(row);
            assert.equal(render(row), text);
            expected += Buffer.byteLength(text);
        }
    }
    const passes = 180;
    const renders = passes * records.length * renderers.length;
    function run(count) {
        let bytes = 0;
        for (let pass = 0; pass < count; pass++) {
            for (const row of records) {
                for (const render of renderers)
                    bytes += Buffer.byteLength(render(row));
            }
        }
        return bytes;
    }
    assert.equal(run(10), 10 * expected);
    const start = performance.now();
    const bytes = run(passes);
    const elapsed = performance.now() - start;
    assert.equal(bytes, expected * passes);
    return { renders, bytes, rendersPerSec: (renders * 1000) / elapsed };
}

const [engine] = process.argv.slice(2);
if (!engine || engine === "--json") {
    runSuite(
        import.meta.url,
        ["tagparse", "tagparse-previous", "eta"],
        ["mixed"],
        6,
    );
} else {
    console.log(JSON.stringify(measure(await compile(engine))));
}
