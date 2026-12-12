---
title: "Migrate from tagparse v1 to v2"
description: "Replace Parser instances and parse-time evaluation with a compiled template and explicit render options."
---

# Migrate from tagparse v1 to v2

Replace Parser instances and parse-time evaluation with a compiled template and explicit render options.

## Before · v1

```js
import { Parser } from "tagparse";
const nodes = new Parser().parse("Hello {user}");
```

## After · v2

```js
import { Template } from "tagparse";
const tpl = Template.compile("Hello {user}");
const nodes = tpl.nodes;
const message = tpl.render({ variables: { user: "Mira" } });
```

Move `lexerOptions.tagStart` and `lexerOptions.tagEnd` directly into the second argument of `compile`. Replace `evaluateTags` with a `tags` map at render time. For code that only parses, use `parse(source).template.nodes`. Update AST checks from `type` to `kind` and variable references from `raw` to `name`.

Test stored templates with missing variables, escaped delimiters and malformed input before deploying. The [diagnostics guide](./diagnostics) explains strict mode.
