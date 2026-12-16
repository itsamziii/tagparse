import { describe, expect, it } from "vitest";
import {
    builtinTags,
    DEFAULT_MAX_ITERATIONS,
    DEFAULT_MAX_OUTPUT_LENGTH,
    defineStructuralTag,
    RenderError,
    RenderLimitError,
    render,
    renderAsync,
    Template,
} from "../src/index.js";

const tags = builtinTags;
const digits = "0,1,2,3,4,5,6,7,8,9";

function nested(depth: number, body = "x"): string {
    let source = body;
    for (let i = 0; i < depth; i++) source = `{each:${digits}|${source}}`;
    return source;
}

// Render through the prepared fast paths, the standalone renderer and the
// async renderer, and return what each one produced or threw.
async function everyRenderer(
    source: string,
    options: Parameters<Template["render"]>[0] = {},
) {
    const tpl = Template.compile(source);
    const all = { tags, ...options };
    const outcome = async (run: () => string | Promise<string>) => {
        try {
            return await run();
        } catch (err) {
            if (!(err instanceof RenderLimitError)) throw err;
            return `${err.limit}:${err.max}`;
        }
    };
    return [
        await outcome(() => tpl.render(all)),
        await outcome(() => render(tpl.compiled, all)),
        await outcome(() => renderAsync(tpl.compiled, all)),
    ];
}

describe("render limits", () => {
    it("exports generous defaults", () => {
        expect(DEFAULT_MAX_OUTPUT_LENGTH).toBe(100_000);
        expect(DEFAULT_MAX_ITERATIONS).toBe(10_000);
    });

    it("stops nested loops before they multiply the output", () => {
        const tpl = Template.compile(nested(7));
        const started = Date.now();
        expect(() => tpl.render({ tags })).toThrow(RenderLimitError);
        expect(Date.now() - started).toBeLessThan(1000);
        try {
            tpl.render({ tags });
        } catch (err) {
            expect(err).toBeInstanceOf(RenderError);
            expect(err).toMatchObject({
                name: "RenderLimitError",
                limit: "maxIterations",
                max: DEFAULT_MAX_ITERATIONS,
                tagName: "each",
            });
            expect((err as RenderLimitError).span).toBeDefined();
        }
    });

    it("stops nested loops that render nothing", async () => {
        const hundred = Array.from({ length: 100 }, (_, i) => i).join(",");
        const source = `{each:${hundred}|{each:${hundred}|{each:${hundred}|}}}`;
        expect(await everyRenderer(source)).toEqual([
            "maxIterations:10000",
            "maxIterations:10000",
            "maxIterations:10000",
        ]);
    });

    it("counts items across every loop in one render", async () => {
        const source = `{each:${digits}|{it}}{each:${digits}|{it}}`;
        expect(await everyRenderer(source, { maxIterations: 19 })).toEqual([
            "maxIterations:19",
            "maxIterations:19",
            "maxIterations:19",
        ]);
        const text = "01234567890123456789";
        expect(await everyRenderer(source, { maxIterations: 20 })).toEqual([
            text,
            text,
            text,
        ]);
    });

    it("allows a loop of exactly maxIterations items on every path", async () => {
        const list = Array.from({ length: 50 }, (_, i) => `n${i}`);
        for (const source of [
            "{each:{list}|[{it}]|,}",
            "{each:{list}|{idx1}.{it}|,}",
            "Top: {each:{list}|{it}}!",
        ]) {
            const ok = await everyRenderer(source, {
                variables: { list },
                maxIterations: 50,
            });
            expect(new Set(ok).size).toBe(1);
            expect(ok[0]).not.toMatch(/^maxIterations/);
            expect(
                await everyRenderer(source, {
                    variables: { list },
                    maxIterations: 49,
                }),
            ).toEqual([
                "maxIterations:49",
                "maxIterations:49",
                "maxIterations:49",
            ]);
        }
    });

    it("allows output of exactly maxOutputLength characters", async () => {
        const name = "x".repeat(20);
        for (const source of [
            "{name}",
            "Hi {name}",
            "{upper:{name}}",
            "{if:{name}|{name}}",
        ]) {
            const length = Template.compile(source).render({
                tags,
                variables: { name },
            }).length;
            const fits = await everyRenderer(source, {
                variables: { name },
                maxOutputLength: length,
            });
            expect(fits.every((text) => text.length === length)).toBe(true);
            expect(
                await everyRenderer(source, {
                    variables: { name },
                    maxOutputLength: length - 1,
                }),
            ).toEqual([
                `maxOutputLength:${length - 1}`,
                `maxOutputLength:${length - 1}`,
                `maxOutputLength:${length - 1}`,
            ]);
        }
    });

    it("caps the joined size of a loop on every path", async () => {
        const list = Array.from({ length: 100 }, () => "item");
        for (const source of [
            "{each:{list}|{it}|, }",
            "{each:{list}|<{it}>|, }",
            "{each:{list}|{idx}{it}|, }",
            "Hi {each:{list}|{it}|, }",
        ]) {
            expect(
                await everyRenderer(source, {
                    variables: { list },
                    maxOutputLength: 300,
                }),
            ).toEqual([
                "maxOutputLength:300",
                "maxOutputLength:300",
                "maxOutputLength:300",
            ]);
        }
    });

    it("checks a large separator before joining", async () => {
        const sep = "-".repeat(60_000);
        expect(
            await everyRenderer("{each:{list}|{it}|{sep}}", {
                variables: { list: ["a", "b", "c"], sep },
            }),
        ).toEqual([
            "maxOutputLength:100000",
            "maxOutputLength:100000",
            "maxOutputLength:100000",
        ]);
    });

    it("caps intermediate strings that never reach the output", async () => {
        const source = `{length:${nested(6)}}`;
        expect(
            await everyRenderer(source, { maxIterations: Infinity }),
        ).toEqual([
            "maxOutputLength:100000",
            "maxOutputLength:100000",
            "maxOutputLength:100000",
        ]);
    });

    it("checks replace before it builds a larger string", async () => {
        let source = "a";
        for (let i = 0; i < 30; i++) source = `{replace:${source}|a|aa}`;
        const started = Date.now();
        expect(await everyRenderer(source)).toEqual([
            "maxOutputLength:100000",
            "maxOutputLength:100000",
            "maxOutputLength:100000",
        ]);
        expect(Date.now() - started).toBeLessThan(1000);
        const tpl = Template.compile("{replace:{s}|a|{r}}");
        expect(() =>
            tpl.render({
                tags,
                variables: { s: "a".repeat(30_000), r: "b".repeat(30_000) },
            }),
        ).toThrow(
            expect.objectContaining({
                limit: "maxOutputLength",
                tagName: "replace",
            }),
        );
    });

    it("checks values from custom tags and variables", async () => {
        const big = "z".repeat(50);
        const custom = {
            ...tags,
            big: () => big,
            wrap: defineStructuralTag(() => big),
        };
        for (const tagName of ["big", "wrap"]) {
            const tpl = Template.compile(`{${tagName}:x}`);
            expect(() =>
                tpl.render({ tags: custom, maxOutputLength: 10 }),
            ).toThrow(expect.objectContaining({ tagName }));
            await expect(
                tpl.renderAsync({ tags: custom, maxOutputLength: 10 }),
            ).rejects.toThrow(expect.objectContaining({ tagName }));
        }
        expect(
            await everyRenderer("{a}{b}", {
                variables: { a: big, b: big },
                maxOutputLength: 99,
            }),
        ).toEqual([
            "maxOutputLength:99",
            "maxOutputLength:99",
            "maxOutputLength:99",
        ]);
    });

    it("turns each limit off with Infinity", async () => {
        const output = await everyRenderer(nested(5), {
            maxIterations: Infinity,
            maxOutputLength: Infinity,
        });
        expect(output.map((text) => text.length)).toEqual([
            100_000, 100_000, 100_000,
        ]);
    });

    it("rejects limits that are not non-negative numbers", async () => {
        const tpl = Template.compile("hi");
        for (const bad of [-1, Number.NaN, "10"]) {
            expect(() =>
                tpl.render({ maxOutputLength: bad as number }),
            ).toThrow(RangeError);
            expect(() => tpl.render({ maxIterations: bad as number })).toThrow(
                RangeError,
            );
            await expect(
                tpl.renderAsync({ maxIterations: bad as number }),
            ).rejects.toThrow(RangeError);
        }
        expect(tpl.render({ maxOutputLength: 2, maxIterations: 0 })).toBe(
            "hi",
        );
    });

    it("leaves realistic Discord templates alone", async () => {
        const roles = Array.from({ length: 25 }, (_, i) => ({
            id: `1${String(i).padStart(17, "0")}`,
        })).map((role) => role.id);
        const menu = await everyRenderer(
            "Pick a role:\n{each:{roles}|{idx1}. <@&{it}>|\n}",
            { variables: { roles } },
        );
        expect(new Set(menu).size).toBe(1);
        expect(menu[0]).toContain("25. <@&");
        const board = await everyRenderer(
            "{each:{names}|{if:{first}|🥇 |}{upper:{it}}|\n}",
            { variables: { names: ["ada", "lin", "kai"] } },
        );
        expect(board).toEqual([
            "🥇 ADA\nLIN\nKAI",
            "🥇 ADA\nLIN\nKAI",
            "🥇 ADA\nLIN\nKAI",
        ]);
    });
});
