---
title: "Built-in tag reference"
description: "Register builtinTags from tagparse to use these handlers in render or renderAsync."
---

# Built-in tag reference

Register builtinTags from tagparse to use these handlers in render or renderAsync.

```js
import { Template, builtinTags } from "tagparse";
Template.compile("{upper:hello}").render({ tags: builtinTags }); // HELLO
```

## Control flow

- `{if:condition|yes|no}` and `{unless:condition|yes|no}` select a branch. The final argument is optional.
- `{each:list|body|separator}` repeats a body. See [loop locals](../guide/loops).
- `{default:value|fallback}` returns the fallback for a falsy value.

## Comparisons

`eq` and `ne` compare two strings. `gt`, `lt`, `gte` and `lte` compare two finite numbers. Comparisons return `"true"` on success and an empty string otherwise. `not` inverts one value’s truthiness.

## Strings

`upper`, `lower` and `trim` transform a single argument. `length` counts JavaScript UTF-16 code units, so an emoji can count as two. `{replace:text|search|replacement}` replaces literal matches.
