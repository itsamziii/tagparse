---
title: "Built-in tag reference"
description: "Tags that every render and renderAsync call can use without registering them."
---

# Built-in tag reference

These tags work in every `render` and `renderAsync` call without registering them. A tag you pass in `tags` with the same name replaces the built-in one.

```js
import { Template } from "tagparse";
Template.compile("{upper:hello}").render(); // HELLO
```

To allow only your own tags, for example in templates that server admins write, pass `builtins: false`. You can then pick individual handlers from `builtinTags`:

```js
import { Template, builtinTags } from "tagparse";
const tpl = Template.compile("{upper:{name}} {each:{list}|{it}}");
tpl.render({
    variables: { name: "kai", list: ["a", "b"] },
    builtins: false,
    tags: { upper: builtinTags.upper },
}); // "KAI " because {each} is not allowed
```

## Control flow

- `{if:condition|yes|no}` and `{unless:condition|yes|no}` select a branch. The final argument is optional.
- `{each:list|body|separator}` repeats a body. See [loop locals](../guide/loops).
- `{default:value|fallback}` returns the fallback for a falsy value.

## Comparisons

`eq` and `ne` compare two strings. `gt`, `lt`, `gte` and `lte` compare two finite numbers. Comparisons return `"true"` on success and an empty string otherwise. `not` inverts one value’s truthiness.

## Strings

`upper`, `lower` and `trim` transform a single argument. `length` counts JavaScript UTF-16 code units, so an emoji can count as two. `{replace:text|search|replacement}` replaces literal matches.
