---
title: "Parse and render functions"
description: "Use the low-level functions to keep diagnostics and the compiled tree separate."
---

# Parse and render functions

Use the low-level functions to keep diagnostics and the compiled tree separate.

```ts
import { parse, render, renderAsync } from "tagparse";
const { template, diagnostics } = parse("Hi {name}");
const options = { variables: { name: "Mira" } };
const text = render(template, options);
const sameText = await renderAsync(template, options);
```

## ParserOptions

`parse(source, options?)` returns a `ParseResult`. Set `tagStart`, `tagEnd` and `escapeChar` to change the default braces and backslash. `maxDepth` defaults to 32. `strict` throws on syntax errors rather than accumulating them.

## RenderOptions

`render(template, options?)` returns a string. `renderAsync` accepts asynchronous handlers and returns a promise of a string. Both take a compiled tree as the first argument.

- `variables` accepts a record or resolver function. `data` supplies the handler context through `ctx.data`.
- `tags` maps names to handlers. Import [built-ins](./built-in-tags) to opt in.
- `onMissingVariable(name, ctx)` and `onMissingTag(name, args, ctx)` can return fallback strings. Missing references default to empty output.
