---
title: "Custom tag handlers"
description: "Register named functions that turn rendered arguments into text."
---

# Custom tag handlers

Register named functions that turn rendered arguments into text.

```js
import { Template } from "tagparse";
const price = Template.compile("Total {usd:{cents}}");
price.render({
    variables: { cents: 425 },
    tags: { usd: ([value]) => "$" + (Number(value) / 100).toFixed(2) },
}); // Total $4.25
```

## Lazy handlers

Use `defineStructuralTag` to receive argument nodes, context and a render function. This version only evaluates the first argument. Register it as `tags: { first }` to use `{first:A|B}`.

```js
import { defineStructuralTag } from "tagparse";
const first = defineStructuralTag((args, ctx, render) =>
    args[0] ? render(args[0]) : "",
);
```

Validate the argument count and format before calling external services.
