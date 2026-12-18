---
title: "Loops and lists"
description: "Render a list with each, a per-item template and an optional separator."
---

# Loops and lists

Render a list with each, a per-item template and an optional separator.

```js
import { Template, builtinTags } from "tagparse";
const list = Template.compile("{each:{names}|{idx1}. {it}| / }");
list.render({ variables: { names: ["Ada", "Lin"] }, tags: builtinTags });
// 1. Ada / 2. Lin
```

## Loop variables

`it` is the current item. `idx` starts at zero and `idx1` starts at one. `first` and `last` are booleans you can pass to a [condition](./conditions).

Comma-separated text works too. Prefer an array when an item includes a comma. An empty array produces an empty string.

## Loop limits

One render can loop over 10,000 items in total by default, counting every item of every loop, nested loops included. Past that, `render()` throws a `RenderLimitError`. Set `maxIterations` to change the limit. See [render limits](../api/parse-and-render#render-limits).
