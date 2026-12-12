---
title: "Template API"
description: "Compile a source string into a reusable Template and render independent messages."
---

# Template API

Compile a source string into a reusable Template and render independent messages.

```ts
import { Template } from "tagparse";
const tpl = Template.compile("Hi {name}", { strict: true });
tpl.render({ variables: { name: "Mira" } }); // Hi Mira
```

## Methods

| Method                               | Returns           | Purpose                                                    |
| ------------------------------------ | ----------------- | ---------------------------------------------------------- |
| `Template.compile(source, options?)` | `Template`        | Parse a string using [parser options](./parse-and-render). |
| `tpl.render(options?)`               | `string`          | Resolve variables and tags synchronously.                  |
| `tpl.renderAsync(options?)`          | `Promise<string>` | Await handlers and variable lookups.                       |

## Properties

`source` holds the original string. `compiled` contains the source and read-only `nodes`. `diagnostics` contains messages with spans. Check `hasWarnings` and `hasErrors` before saving edits.

`variableNames` and `tagNames` return sets of names referenced in the tree, including branches that may never render. Loop locals can appear in these sets.
