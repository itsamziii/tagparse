import { defineConfig } from "vitepress";

const root = "https://itsamziii.github.io/tagparse/";
const sections = {
    guide: [
        "Getting started",
        "Syntax",
        "Nested data",
        "Conditions",
        "Loops",
        "Text formatting",
        "Custom tags",
        "Async data",
        "Diagnostics",
        "Migration",
    ],
    discord: [
        "Welcome messages",
        "Embeds",
        "Timestamps",
        "Mentions",
        "Moderation",
    ],
    api: [
        "Template",
        "Parse and render",
        "Built-in tags",
        "Discord helpers",
        "AST visitors",
    ],
    examples: ["Leaderboard", "Event reminder", "Role menu"],
};
const sidebar = Object.entries(sections).map(([group, names]) => ({
    text: {
        guide: "Guide",
        discord: "Discord.js",
        api: "API reference",
        examples: "Recipes",
    }[group],
    items: names.map((text) => ({
        text,
        link: "/" + group + "/" + text.toLowerCase().replaceAll(" ", "-"),
    })),
}));
export default defineConfig({
    title: "tagparse",
    base: "/tagparse/",
    appearance: { initialValue: "dark" },
    description: "TypeScript message templates for Discord bots and chat apps.",
    sitemap: { hostname: root },
    head: [["link", { rel: "icon", href: "/tagparse/mark.svg" }]],
    transformHead({ pageData: p }) {
        if (p.relativePath === "404.md") return [];
        const url =
            root +
            p.relativePath.replace(/index\.md$/, "").replace(/\.md$/, ".html");
        return [
            ["link", { rel: "canonical", href: url }],
            ["meta", { property: "og:url", content: url }],
            [
                "meta",
                { property: "og:title", content: p.title + " | tagparse" },
            ],
            ["meta", { property: "og:description", content: p.description }],
        ];
    },
    themeConfig: {
        logo: "/mark.svg",
        search: { provider: "local" },
        sidebar,
        nav: [
            { text: "Guide", link: "/guide/getting-started" },
            { text: "Discord.js", link: "/discord/welcome-messages" },
            { text: "API", link: "/api/template" },
            { text: "Examples", link: "/examples/leaderboard" },
            { text: "Playground", link: "/playground" },
        ],
        socialLinks: [
            { icon: "github", link: "https://github.com/itsamziii/tagparse" },
        ],
        footer: {
            message:
                'Released under the MIT License · <a href="https://npmjs.com/package/tagparse">tagparse on npm</a>',
        },
    },
});
