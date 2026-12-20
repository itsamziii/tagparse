import { describe, expect, it } from "vitest";
import { discordTags, escapeDiscord } from "../src/discord.js";
import {
    builtinTags,
    defineStructuralTag,
    pathResolver,
    render,
    renderAsync,
    Template,
} from "../src/index.js";

const Z = "\u200B";
const tags = { ...builtinTags, ...discordTags };

// Render through the prepared fast paths, the standalone renderer and the
// async renderer, and return all three results.
async function everyRenderer(
    source: string,
    options: Parameters<Template["render"]>[0] = {},
) {
    const tpl = Template.compile(source);
    const all = { tags, ...options };
    return [
        tpl.render(all),
        render(tpl.compiled, all),
        await renderAsync(tpl.compiled, all),
    ];
}

async function same(
    source: string,
    options: Parameters<Template["render"]>[0],
    expected: string,
) {
    expect(await everyRenderer(source, options)).toEqual([
        expected,
        expected,
        expected,
    ]);
}

describe("mention escaping", () => {
    it("escapes pings in variables by default", async () => {
        const variables = {
            a: "@everyone",
            b: "@here",
            c: "<@123456789012345678>",
            d: "<@!123456789012345678>",
            e: "<@&123456789012345678>",
        };
        await same(
            "{a} {b} {c} {d} {e}",
            { variables },
            `@${Z}everyone @${Z}here <@${Z}123456789012345678> ` +
                `<@${Z}!123456789012345678> <@${Z}&123456789012345678>`,
        );
    });

    it("escapes the variable in front of a tag", async () => {
        await same(
            "{name}: {if:{ok}|yes|no}",
            { variables: { name: "@here", ok: true } },
            `@${Z}here: yes`,
        );
    });

    it("leaves mentions written in the template alone", async () => {
        await same(
            "@everyone {mention:{id}} <@&42> {name}",
            { variables: { id: "123456789012345678", name: "Mira" } },
            "@everyone <@123456789012345678> <@&42> Mira",
        );
    });

    it("leaves custom tag output alone", async () => {
        await same(
            "{ping:all} {name}",
            {
                tags: { ...tags, ping: () => "@everyone" },
                variables: { name: "@everyone" },
            },
            `@everyone @${Z}everyone`,
        );
    });

    it("stops two values from forming a mention together", async () => {
        const cases: [Record<string, string>, string][] = [
            [{ a: "@every", b: "one" }, `@${Z}everyone`],
            [{ a: "@", b: "here" }, `@${Z}here`],
            [{ a: "<", b: "@123>" }, `<@${Z}123>`],
            [{ a: "<@", b: "123>" }, `<@${Z}123>`],
            [{ a: "<@1", b: "23>" }, `<@${Z}123>`],
        ];
        for (const [variables, expected] of cases)
            await same("{a}{b}", { variables }, expected);
    });

    it("escapes loop items in every loop shape", async () => {
        const list = ["@here", "<@1>", "Mira"];
        const expected = [`@${Z}here`, `<@${Z}1>`, "Mira"];
        await same(
            "{each:{list}|{it}|, }",
            { variables: { list } },
            expected.join(", "),
        );
        await same(
            "Team: {each:{list}|- {it}|\n}",
            { variables: { list } },
            `Team: ${expected.map((x) => `- ${x}`).join("\n")}`,
        );
        await same(
            "{each:{list}|{idx1}. {it}|\n}",
            { variables: { list } },
            expected.map((x, i) => `${i + 1}. ${x}`).join("\n"),
        );
        await same(
            "{each:{list}|{it}}",
            { variables: { list: "<@1,23>" } },
            `<@${Z}123>`,
        );
    });

    it("escapes values from resolvers and nested paths", async () => {
        await same(
            "{user.name}",
            {
                variables: pathResolver({ user: { name: "@everyone" } }),
            },
            `@${Z}everyone`,
        );
        await same("{name}", { variables: () => "@here" }, `@${Z}here`);
    });

    it("escapes locals that a structural tag passes", async () => {
        const greet = defineStructuralTag((args, _ctx, renderArg) => {
            const body = args[0];
            return body ? renderArg(body, { who: "@everyone" }) : "";
        });
        await same(
            "{greet:hi {who}}",
            { tags: { ...tags, greet } },
            `hi @${Z}everyone`,
        );
    });

    it("leaves ordinary @ signs alone", async () => {
        await same(
            "{a} {b} {c}",
            {
                variables: {
                    a: "mira@example.com",
                    b: "@mira",
                    c: "meet @ 5",
                },
            },
            "mira@example.com @mira meet @ 5",
        );
    });

    it("agrees with {escape} and never escapes twice", async () => {
        const text = "**hi** @everyone";
        await same(
            "{escape:{text}}",
            { variables: { text } },
            escapeDiscord(text),
        );
        await same(
            "{each:{list}|{it}}",
            { variables: { list: [`@${Z}here`] } },
            `@${Z}here`,
        );
    });

    it("can be turned off", async () => {
        const variables = { a: "@everyone", list: ["<@1>", "@here"] };
        await same(
            "{a} {each:{list}|{it}|, }",
            { variables, escapeMentions: false },
            "@everyone <@1>, @here",
        );
        await same("{a}", { variables, escapeMentions: false }, "@everyone");
    });
});
