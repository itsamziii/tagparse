import { describe, expect, it } from "vitest";
import { builtinTags, MaxDepthError, Template } from "../src/index.js";
import { Lexer } from "../src/lib/lexer/Lexer.js";
import { Stream } from "../src/lib/lexer/Stream.js";

describe("streaming compilation", () => {
    it("keeps code point offsets when slicing mixed Unicode text", () => {
        const input = "a⭐👋\n🙂z";
        const stream = new Stream(input);
        expect(stream.advanceN(3)).toBe("a⭐👋");
        expect(stream.position).toEqual({ line: 1, column: 4, offset: 3 });
        expect(stream.codeUnitOffset).toBe(4);
        expect(stream.peek(1)).toBe("🙂".codePointAt(0));
        expect(stream.peek(-1)).toBe("👋".codePointAt(0));
        expect(stream.length).toBe(6);
        expect(stream.advanceN(12)).toBe("\n🙂z");
        expect(stream.position).toEqual({ line: 2, column: 3, offset: 6 });
        expect(stream.codeUnitOffset).toBe(input.length);
        expect(stream.advance()).toBe(-1);
        expect(stream.peek()).toBe(-1);
        expect(stream.eof()).toBe(true);
    });

    it("preserves lone surrogates and multi-code-point delimiters", () => {
        const opts = { tagStart: "🌱[", tagEnd: "]🌱" };
        const source = "\ud800🙂🌱[name]🌱\udc00";
        const tokens = [...new Lexer(source, opts)];
        expect(tokens.map((t) => t.value)).toEqual([
            "\ud800🙂",
            "🌱[",
            "name",
            "]🌱",
            "\udc00",
            "",
        ]);
        expect(tokens.map((t) => t.span.start.offset)).toEqual([
            0, 2, 4, 8, 10, 11,
        ]);
        expect(
            Template.compile(source, opts).render({
                variables: { name: "Ada" },
            }),
        ).toBe("\ud800🙂Ada\udc00");
    });

    it("recovers the next variable after a malformed tag and reports EOF", () => {
        const tpl = Template.compile("👋\n{bad|tag}{x}{upper:hi");
        expect(tpl.diagnostics.map((d) => d.span.start)).toEqual([
            { line: 2, column: 5, offset: 6 },
            { line: 2, column: 13, offset: 14 },
        ]);
        expect(
            tpl.render({ variables: { x: "OK" }, tags: builtinTags }),
        ).toMatch(/OKHI$/);
    });

    it("accepts the default nesting limit and rejects one more level", () => {
        const nested = (depth: number) =>
            `${"{upper:".repeat(depth)}a${"}".repeat(depth)}`;
        expect(Template.compile(nested(32)).render({ tags: builtinTags })).toBe(
            "A",
        );
        expect(() => Template.compile(nested(33))).toThrow(MaxDepthError);
    });

    it("isolates loop locals across asynchronous renders", async () => {
        const template = Template.compile("{each:a,b,c|{wait:x}|,}");
        const result = await template.renderAsync({
            tags: {
                ...builtinTags,
                wait: async (_args, ctx) => {
                    await Promise.resolve();
                    return `${ctx.locals.get("idx1")}=${ctx.locals.get("it")}`;
                },
            },
        });
        expect(result).toBe("1=a,2=b,3=c");
    });
});
