---
title: "Template syntax"
description: "Use placeholders, nested tags and custom delimiters in a message template."
---

# Template syntax

Use placeholders, nested tags and custom delimiters in a message template.

| Form                     | Meaning                                             |
| ------------------------ | --------------------------------------------------- |
| `{name}`                 | Variable substitution                               |
| `{tag:arg}`              | Tag with one argument                               |
| `{tag:arg1\|arg2\|arg3}` | Tag with multiple pipe-separated arguments          |
| `{outer:{inner}}`        | Nested tags — inner evaluates first                 |
| `\{` `\}` `\|` `\\`      | Escape a delimiter (write a literal `{`, `}`, etc.) |

## Read a nested tag

In `{upper:{name}}` the inner variable supplies the argument to `upper`. `upper` is a [built-in tag](../api/built-in-tags), so it works without registering it. To print braces literally in a JavaScript string, double the backslash.

```js
import { Template } from "tagparse";
Template.compile("Use \\{name\\} here").render(); // Use {name} here
```

## Custom delimiters

```ts
const tpl = Template.compile("Hi <%= name %>!", {
    tagStart: "<%=",
    tagEnd: "%>",
});
```
