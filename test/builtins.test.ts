import { describe, expect, it } from "vitest";
import {
    builtinTags,
    defineStructuralTag,
    render,
    renderAsync,
    Template,
} from "../src/index.js";

type Options = Parameters<Template["render"]>[0];

// Render through the prepared fast paths, the standalone renderer and the
// async renderer, and return all three results.
async function everyRenderer(source: string, options: Options = {}) {
    const tpl = Template.compile(source);
    return [
        tpl.render(options),
        render(tpl.compiled, options),
        await renderAsync(tpl.compiled, options),
    ];
}

async function same(source: string, options: Options, expected: string) {
    expect(await everyRenderer(source, options)).toEqual([
        expected,
        expected,
        expected,
    ]);
}

describe("built-in tags", () => {
    it("are available without passing them", async () => {
        await same("{upper:hi}", {}, "HI");
        await same("{if:{x}|yes|no}", { variables: { x: "1" } }, "yes");
        await same("{each:a,b|[{it}]}", {}, "[a][b]");
        await same(
            "Hi {name}, {lower:{name}}",
            { variables: { name: "Ana" } },
            "Hi Ana, ana",
        );
    });

    it("work inside custom tags and nested structural tags", async () => {
        const wrap = defineStructuralTag((args, _ctx, r) => {
            return `<${r(args[0] ?? "", { n: "x" })}>`;
        });
        const tpl = Template.compile("{wrap:{upper:{n}}}");
        expect(tpl.render({ tags: { wrap } })).toBe("<X>");
        expect(render(tpl.compiled, { tags: { wrap } })).toBe("<X>");
        await same("{each:a,b|{if:{it}|{upper:{it}}}}", {}, "AB");
    });

    it("lose to a tag of the same name in tags", async () => {
        await same("{upper:hi}", { tags: { upper: () => "mine" } }, "mine");
        await same("{each:a,b|x}", { tags: { each: () => "mine" } }, "mine");
    });

    it("stay missing when tags sets the name to undefined", async () => {
        const tags = { upper: undefined } as unknown as Options["tags"];
        await same(
            "{upper:hi}",
            { tags, onMissingTag: (name) => `?${name}` },
            "?upper",
        );
    });

    it("are off with builtins: false", async () => {
        const onMissingTag = (name: string) => `?${name}`;
        await same(
            "{upper:hi} {each:a|x}",
            { builtins: false, onMissingTag },
            "?upper ?each",
        );
        await same("{upper:hi}", { builtins: false, tags: builtinTags }, "HI");
    });

    it("don't expose names from Object.prototype", async () => {
        const onMissingTag = (name: string) => `?${name}`;
        const tags = Object.create(null) as Options["tags"];
        await same(
            "{toString:x} {constructor:x}",
            { tags, onMissingTag },
            "?toString ?constructor",
        );
    });

    it("still read a getter in tags once per use", async () => {
        let reads = 0;
        const tags = {
            get upper() {
                reads++;
                return () => "got";
            },
        };
        const tpl = Template.compile("{upper:a}{upper:b}");
        expect(tpl.render({ tags })).toBe("gotgot");
        expect(reads).toBe(2);
    });
});
