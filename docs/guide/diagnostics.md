---
title: "Template diagnostics"
description: "Check a user-authored message before saving it and show the location of a syntax error."
---

# Template diagnostics

Check a user-authored message before saving it and show the location of a syntax error.

```js
import { Template } from "tagparse";
const tpl = Template.compile("Hello {unclosed");
for (const problem of tpl.diagnostics) {
    const { line, column } = problem.span.start;
    console.log(line, column, problem.message, problem.hint);
}
```

## Reject invalid templates

Check `tpl.hasErrors` before saving. Use `{ strict: true }` as the second compile argument to throw on syntax errors. Catch exceptions at your input boundary, including excessive nesting.

A valid template may still reference an unavailable tag. Compare `tpl.tagNames` with the keys in your handler registry. [Inspect the syntax tree](../api/ast-visitors) for more detailed checks.
