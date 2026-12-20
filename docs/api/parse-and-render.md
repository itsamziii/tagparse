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
- `tags` maps names to handlers. A tag here replaces a [built-in tag](./built-in-tags) of the same name.
- `builtins` makes the built-in tags available. It defaults to `true`. Pass `false` to allow only the tags in `tags`.
- `onMissingVariable(name, ctx)` and `onMissingTag(name, args, ctx)` can return fallback strings. Missing references default to empty output.
- `maxOutputLength` caps the rendered output and every string produced on the way, such as a tag argument or a loop body. It defaults to 100,000 characters.
- `maxIterations` caps the total number of `{each}` items in one render, nested loops included. It defaults to 10,000.
- `escapeMentions` escapes `@everyone`, `@here`, user mentions and role mentions in interpolated values. It defaults to `true`. See [mentions and escaping](../discord/mentions).

## Render limits

A template that loops inside a loop multiplies its output. Ten items nested seven deep is 10 million lines from a template under 200 characters. The render limits stop that early with a `RenderLimitError`, so a template written by a server admin cannot freeze your bot.

```ts
import { RenderLimitError, Template } from "tagparse";

const tpl = Template.compile(userTemplate);
try {
    const text = tpl.render({ variables });
} catch (err) {
    if (err instanceof RenderLimitError) {
        // err.limit is "maxOutputLength" or "maxIterations", err.max its value.
        // err.tagName and err.span point at the innermost tag that hit it.
    }
}
```

The defaults sit well above Discord's 2,000 character message and 6,000 character embed limits. Lower them to match where the text goes, for example `maxOutputLength: 2000` for message content. Pass `Infinity` to turn a limit off. `RenderLimitError` extends `RenderError`, so existing `RenderError` handling still catches it.

Custom tag results count toward `maxOutputLength`. A custom tag that loops is not counted against `maxIterations`, so keep its own work bounded.
