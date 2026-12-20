# tagparse

[![npm version](https://img.shields.io/npm/v/tagparse.svg)](https://www.npmjs.com/package/tagparse)
[![CI](https://github.com/itsamziii/tagparse/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/itsamziii/tagparse/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-green.svg)](https://github.com/itsamziii/tagparse/blob/main/LICENSE)

**tagparse** is a TypeScript template engine for Discord bots and other chat apps. Let server admins customize messages like `Welcome {name}!` while your bot controls the data and tags each template can use.

[Try the playground](https://itsamziii.github.io/tagparse/playground.html) · [Read the docs](https://itsamziii.github.io/tagparse/) · [Browse Discord.js examples](https://itsamziii.github.io/tagparse/discord/welcome-messages.html)

## Install

```bash
npm install tagparse
```

Requires Node.js 20 or later. Includes TypeScript declarations and supports ESM and CommonJS. No runtime dependencies.

Upgrading from 2.x? Values no longer ping by default and Node 18 is no longer supported. The [migration guide](https://itsamziii.github.io/tagparse/guide/migration.html) covers both.

## Render your first message

Save this as `welcome.mjs` and run `node welcome.mjs`. You can try it without a Discord account or bot token.

```js
import { Template, builtinTags } from "tagparse";

const welcome = Template.compile(
    "Welcome {name}! {if:{returning}|Good to see you again.|Start here.}",
);

function greet(name, returning) {
    return welcome.render({
        variables: { name, returning },
        tags: builtinTags,
    });
}

console.log(greet("Mira", false)); // Welcome Mira! Start here.
console.log(greet("Kai", true)); // Welcome Kai! Good to see you again.
```

Compile when the template changes. Each call to `render()` supplies fresh values. Plain placeholders like `{name}` work with just `variables`. Pass `builtinTags` to enable conditions, loops and text formatting.

## Template syntax

| Template                             | Result                             |
| ------------------------------------ | ---------------------------------- |
| `{upper:hello}`                      | `HELLO`                            |
| `{if:{gte:120\|100}\|Gold\|Silver}`  | `Gold`                             |
| `{each:red,blue\|{idx1}. {it}\| / }` | `1. red / 2. blue`                 |
| `{default:{nickname}\|Guest}`        | `Guest` when `nickname` is missing |

Use [pathResolver](https://itsamziii.github.io/tagparse/guide/nested-data.html) for nested data like `{member.name}`. You can also [register custom tags](https://itsamziii.github.io/tagparse/guide/custom-tags.html) or [await a lookup](https://itsamziii.github.io/tagparse/guide/async-data.html) with `renderAsync()`.

## Discord mentions and timestamps

The optional `tagparse/discord` entry point formats Discord message text. Your bot sends the result through its Discord client.

```js
import { Template } from "tagparse";
import { discordTags } from "tagparse/discord";

const reminder = Template.compile(
    "{mention:{id}} — {escape:{event}} starts {timestamp:{when}|R}.",
);

const content = reminder.render({
    variables: {
        id: "123456789012345678",
        event: "Game night",
        when: 1800000000,
    },
    tags: discordTags,
});

console.log(content);
// <@123456789012345678> — Game night starts <t:1800000000:R>.
```

Keep Discord IDs as strings and use Unix seconds for timestamps. To combine Discord helpers and built-ins, pass `tags: { ...builtinTags, ...discordTags }` with both imports.

**Values can't ping.** Since 3.0, every value a render interpolates has `@everyone`, `@here`, user mentions and role mentions escaped, so a member named `@everyone` stays plain text. Mentions written in the template and the `{mention}` tag still work. Pass `escapeMentions: false` to turn this off. Markdown escaping stays opt-in with `{escape:{event}}`. Discord's `allowedMentions: { parse: [] }` is still the strongest guard, because a template author can always write a literal mention. See [mentions and escaping](https://itsamziii.github.io/tagparse/discord/mentions.html).

## Check templates before saving

Missing variables and unregistered tags produce empty text by default. A template can parse successfully and still contain a typo. For a simple greeting, check both syntax and the variable names your bot exposes.

```js
import { Template } from "tagparse";

const tpl = Template.compile("Welcome {nmae}!");
const allowed = new Set(["name"]);
const unknown = [...tpl.variableNames].filter((key) => !allowed.has(key));

if (tpl.hasErrors) {
    console.log(tpl.diagnostics);
} else if (unknown.length) {
    console.log("Unknown variables", unknown); // ["nmae"]
}
```

Rendering stops with a `RenderLimitError` once output passes 100,000 characters or loops pass 10,000 items in total, so a template like nested `{each}` loops cannot freeze your bot. Set `maxOutputLength` and `maxIterations` to change the limits. See [render limits](https://itsamziii.github.io/tagparse/api/parse-and-render.html#render-limits).

For templates with loops, account for local names such as `it` and `idx1`. See [diagnostics](https://itsamziii.github.io/tagparse/guide/diagnostics.html) and the [Template API](https://itsamziii.github.io/tagparse/api/template.html).

## Benchmarks

Run the [benchmark script](https://github.com/itsamziii/tagparse/blob/main/test/bench.mjs) from a checkout with Node.js 24.11+ and pnpm 10.33.2.

```bash
git clone https://github.com/itsamziii/tagparse.git
cd tagparse
pnpm install --frozen-lockfile
pnpm run bench
```

The command builds the package and reports the median of seven samples after two warm-ups for each case.

- **Compile and render time** measures each step separately on repeated ASCII messages from 1,000 to 500,000 bytes. The script checks that each template parses and produces the expected text.
- **Render throughput** measures batches of 100,000 renders of one precompiled greeting, alternating between two sets of variables.

These are in-memory measurements. They exclude network requests, database queries and Discord delivery. For a result that reflects your bot, try your own message sizes, tag handlers and input data.

For a [reproducible comparison with Eta, Handlebars and Mustache](https://github.com/itsamziii/tagparse/tree/main/benchmarks), run the separate benchmark suite. It checks matching output and measures first use, repeated rendering and tail latency. A second test compares compilation, peak memory and garbage collection with tagparse 2.0.3.

## Project links

If tagparse helps you build a bot, [star the repository](https://github.com/itsamziii/tagparse). When reporting a bug, include the template, sample variables and expected output.

[API reference](https://itsamziii.github.io/tagparse/api/template.html) · [Migration guide](https://itsamziii.github.io/tagparse/guide/migration.html) · [Changelog](https://github.com/itsamziii/tagparse/blob/main/CHANGELOG.md) · [Contributing](https://github.com/itsamziii/tagparse/blob/main/CONTRIBUTING.md) · [Report a bug](https://github.com/itsamziii/tagparse/issues/new)

Inspired by [ikigai](https://github.com/aelxxs/ikigai). Released under the [MIT license](https://github.com/itsamziii/tagparse/blob/main/LICENSE).
