---
title: "Migrate between major versions"
description: "Upgrade from tagparse v2 to v3, or from v1 to v2."
---

# Migrate between major versions

## From v2 to v3

tagparse 3 has four breaking changes: it needs Node.js 20 or later, values can no longer ping anyone by default, built-in tags work without registering them, and the lexer internals are no longer exported. The rendering API is otherwise the same, so most bots upgrade by bumping the version.

```bash
npm install tagparse@3
```

### Node.js 20 or later

The `engines` field now asks for Node.js 20, and CI tests Node 20, 22, 24 and 26. If you are still on Node 18, stay on tagparse 2.x until you upgrade Node.

### Values can't ping

Every value a render interpolates has `@everyone`, `@here`, user mentions and role mentions escaped with a zero-width space. That covers `variables`, resolvers, `pathResolver` and `{each}` items. Mentions written in the template and the output of tags such as `{mention:id}` are unchanged.

```js
const tpl = Template.compile("Welcome {name}!");
tpl.render({ variables: { name: "@everyone" } });
// v2: "Welcome @everyone!" pings the whole server
// v3: "Welcome @\u200Beveryone!" looks the same and pings no one
```

Check for these before you upgrade:

- **Ready-made mentions in values.** `variables: { owner: "<@123456789012345678>" }` no longer pings. Pass the ID and write `{mention:{ownerId}}` in the template, or render with `escapeMentions: false`.
- **Comparisons and lengths.** The zero-width space is part of the value, so `{eq:{name}|@everyone}` no longer matches and `{length}` counts one more character per escaped `@`.
- **Your own tags.** Custom tag output is not escaped. If a tag returns user data, escape it with `escapeDiscordMentions()` from `tagparse/discord`.

Keep sending with `allowedMentions`, because a template author can still write a literal `@everyone`. See [mentions and escaping](../discord/mentions) for the full rules.

### Built-in tags on by default

`{if}`, `{each}`, `{upper}` and the other [built-in tags](../api/built-in-tags) now work without passing `builtinTags`. A tag in `tags` with the same name still replaces the built-in one, and `tags: { ...builtinTags, ...discordTags }` keeps working, so you can drop the spread when you like.

```js
// v2
tpl.render({ variables, tags: { ...builtinTags, ...discordTags } });
// v3
tpl.render({ variables, tags: discordTags });
```

If you render templates that server admins write and you relied on leaving the built-ins out, pass `builtins: false`. That restores the v2 behavior, and only the tags in `tags` run. The same applies if `onMissingTag` handled a name such as `if` or `each`.

### Lexer internals removed

`Lexer`, `Stream`, `TokenKindValues`, `NodeKindValues` and the `Token` and `TokenKind` types are no longer exported. They were never documented. To check a node's kind in a [visitor](../api/ast-visitors), compare `node.kind` with its string, such as `"Tag"`. The `NodeKind` type is still exported.

### Coming from 2.1 or earlier

tagparse 2.2 added [render limits](../api/parse-and-render#render-limits). A render that produces more than 100,000 characters or loops over more than 10,000 `{each}` items throws a `RenderLimitError`. Raise `maxOutputLength` or `maxIterations` if your bot legitimately renders more, or pass `Infinity` to turn a limit off.

## From v1 to v2

Replace Parser instances and parse-time evaluation with a compiled template and explicit render options.

### Before · v1

```js
import { Parser } from "tagparse";
const nodes = new Parser().parse("Hello {user}");
```

### After · v2

```js
import { Template } from "tagparse";
const tpl = Template.compile("Hello {user}");
const nodes = tpl.nodes;
const message = tpl.render({ variables: { user: "Mira" } });
```

Move `lexerOptions.tagStart` and `lexerOptions.tagEnd` directly into the second argument of `compile`. Replace `evaluateTags` with a `tags` map at render time. For code that only parses, use `parse(source).template.nodes`. Update AST checks from `type` to `kind` and variable references from `raw` to `name`.

Test stored templates with missing variables, escaped delimiters and malformed input before deploying. The [diagnostics guide](./diagnostics) explains strict mode.
