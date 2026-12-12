---
title: "AST visitors"
description: "Inspect nested variables and tags in the abstract syntax tree before rendering."
---

# AST visitors

Inspect nested variables and tags in the abstract syntax tree before rendering.

```ts
import { Template, walk } from "tagparse";
const tpl = Template.compile("{upper:{name}}");
const names = new Set<string>();
walk(tpl.nodes, {
    visitVariable(node) {
        names.add(node.name);
    },
});
// names contains "name"
```

## Traversal

`walk(nodes, visitor)` visits nodes depth-first and returns void. Each callback receives a node and a context with `parent`, `depth` and `index`. Return `"skip"` from `enter` to skip children or `"stop"` to end traversal.

Use `collectVariableNames(nodes)` or `collectTagNames(nodes)` for a set of unique names. Check names against a list of permitted variables before exposing user-editable templates.
