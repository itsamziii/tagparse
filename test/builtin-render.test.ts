import { describe, expect, it } from "vitest";
import {
    builtinTags,
    defineStructuralTag,
    RenderError,
    Template,
} from "../src/index.js";

const tags = builtinTags;
const roster = Template.compile("{each:{items}|[{it}]|{sep}}");

describe("synchronous built-in rendering", () => {
    it("reads getters once and evaluates a separator for nonempty lists only", () => {
        const trace: string[] = [];
        let items: string[] = [];
        const variables = {
            get items() {
                trace.push("items");
                return items;
            },
            sep: () => {
                trace.push("sep");
                return " / ";
            },
        };
        expect(roster.render({ variables, tags })).toBe("");
        items = ["A"];
        expect(roster.render({ variables, tags })).toBe("[A]");
        items = ["", "x,y", "🌱"];
        expect(roster.render({ variables, tags })).toBe("[] / [x,y] / [🌱]");
        expect(trace).toEqual(["items", "items", "sep", "items", "sep"]);
    });

    it("uses the serialized snapshot even if the separator mutates the input", () => {
        let calls = 0;
        const items = Object.assign(["x", "y"], {
            join: null,
            toJSON() {
                calls++;
                return this.slice().reverse();
            },
        });
        const variables = {
            items,
            sep: () => {
                items.pop();
                return ":";
            },
        };
        expect(roster.render({ variables, tags })).toBe("[y]:[x]");
        expect(calls).toBe(1);
    });

    it("preserves sparse arrays, mixed JSON types and throwing index getters", () => {
        const items: unknown[] = ["a", null, 2, false, { n: 1 }, ["b"]];
        items.length++;
        expect(roster.render({ variables: { items }, tags })).toBe(
            '[a][][2][false][{"n":1}][["b"]][]',
        );
        let reads = 0;
        Object.defineProperty(items, 0, {
            get() {
                reads++;
                throw Error("bad index");
            },
        });
        expect(roster.render({ variables: { items }, tags })).toBe("");
        expect(reads).toBe(1);
    });

    it("keeps local indices, outer separators and repeated variables on fallback", () => {
        let reads = 0;
        const tpl = Template.compile("{each:{items}|{idx1}:{it}/{it}|{it}}");
        expect(
            tpl.render({
                tags,
                variables: {
                    items: () => {
                        reads++;
                        return ["a", "b"];
                    },
                    it: "-",
                },
            }),
        ).toBe("1:a/a-2:b/b");
        expect(reads).toBe(1);
    });

    it("uses the current handler including aliases, getters and custom receivers", () => {
        const tpl = Template.compile("{each:x,y|[{it}]}");
        const reads: string[] = [];
        const handler = {
            structural: true as const,
            get handle() {
                reads.push("handle");
                return function (this: unknown) {
                    return this === handler ? "custom" : "wrong receiver";
                };
            },
        };
        expect(tpl.render({ tags })).toBe("[x][y]");
        expect(
            tpl.render({
                tags: {
                    get each() {
                        reads.push("tag");
                        return handler;
                    },
                },
            }),
        ).toBe("custom");
        expect(reads).toEqual(["tag", "handle"]);
        expect(tpl.render({ tags: { each: () => "eager" } })).toBe("eager");
        expect(tpl.render({ tags: { each: tags.if } })).toBe("[]");
        expect(tpl.render({})).toBe("[x][y]");
        expect(
            tpl.render({
                builtins: false,
                onMissingTag: (_, args) => args.join("/"),
            }),
        ).toBe("x,y/[]");
        expect(tpl.render({ tags })).toBe("[x][y]");
    });

    it("does not skip callbacks supplied by a wrapper around each", () => {
        const calls: string[] = [];
        const wrapped = defineStructuralTag((args, ctx, render) =>
            tags.each.handle(args, ctx, (arg, locals) => {
                if (locals) calls.push(String(locals.it));
                return render(arg, locals);
            }),
        );
        expect(
            roster.render({
                tags: { each: wrapped },
                variables: { items: ["a", "b"] },
            }),
        ).toBe("[a][b]");
        expect(calls).toEqual(["a", "b"]);
    });

    it("keeps conditionals lazy, including nested loops and missing hooks", () => {
        const tpl = Template.compile(
            "{unless:{flag}|{each:{list}|({it})|{sep}}|{skip}}",
        );
        const trace: string[] = [];
        const out = tpl.render({
            tags,
            variables: (key, ctx) => {
                trace.push(`${key}:${ctx.depth}`);
                return key === "list" ? ["x", "y"] : undefined;
            },
            onMissingVariable: (key, ctx) => {
                trace.push(`missing:${key}:${ctx.depth}`);
                return key === "flag" ? " No " : "|";
            },
        });
        expect(out).toBe("(x)|(y)");
        expect(trace).toEqual([
            "flag:1",
            "missing:flag:1",
            "list:2",
            "sep:2",
            "missing:sep:2",
        ]);
    });

    it("keeps the innermost tag name, span and cause on errors", () => {
        const reason = Error("failed");
        const tpl = Template.compile("{if:yes|{each:{items}|{it}}|no}");
        expect(() =>
            tpl.render({
                tags,
                variables: {
                    get items() {
                        throw reason;
                    },
                },
            }),
        ).toThrow(
            expect.objectContaining({
                name: "RenderError",
                tagName: "each",
                cause: reason,
                span: expect.objectContaining({
                    start: expect.objectContaining({ offset: 8 }),
                }),
            }),
        );
    });

    it("preserves render depth checks for literal branches", () => {
        const deep = Template.compile(
            `${"{if:1|".repeat(65)}ok${"}".repeat(65)}`,
            { maxDepth: 80 },
        );
        expect(() => deep.render({ tags })).toThrow(RenderError);
    });

    it("keeps asynchronous rendering independent when reusing a compiled template", async () => {
        const tpl = Template.compile("{if:{ok}|{each:{items}|<{it}>|,}|no}");
        const outputs = await Promise.all(
            Array.from({ length: 32 }, (_, i) =>
                tpl.renderAsync({
                    tags,
                    variables: async (key) =>
                        key === "ok" ? i % 2 === 0 : [String(i), "x"],
                }),
            ),
        );
        expect(outputs).toEqual(
            Array.from({ length: 32 }, (_, i) =>
                i % 2 === 0 ? `<${i}>,<x>` : "no",
            ),
        );
    });
});
