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

Comma-separated text works too. Prefer an array when an item includes a comma. An empty array produces an empty string. Limit list sizes before rendering user-defined loops.
