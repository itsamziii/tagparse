---
title: "Migrate between major versions"
description: "Upgrade from tagparse v2 to v3, or from v1 to v2."
---

# Migrate between major versions

## From v2 to v3

tagparse 3 needs Node.js 20 or later. Values interpolated into a template now have their Discord pings escaped by default, so `@everyone`, `@here`, `<@id>` and `<@&id>` in your data no longer notify anyone. Mentions written in the template and the `{mention}` tag are unchanged.

If you pass ready-made mentions as values, for example `variables: { owner: "<@123456789012345678>" }`, switch to `{mention:{ownerId}}` or render with `escapeMentions: false`. See [mentions and escaping](../discord/mentions).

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
