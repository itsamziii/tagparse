---
title: "Conditional messages"
description: "Select which part of a message to render with if, unless and comparison tags."
---

# Conditional messages

Select which part of a message to render with if, unless and comparison tags.

```js
import { Template, builtinTags } from "tagparse";
const tier = Template.compile("{if:{gte:{score}|100}|Gold|Silver}");
tier.render({ tags: builtinTags, variables: { score: 120 } }); // Gold
```

## What counts as false?

An empty string and the values `0`, `false`, `no`, `null` and `undefined` are falsy. Word comparisons ignore case. Test numbers explicitly with `gt` or `gte` when a threshold matters.

## Skip a branch

`{unless:{verified}|Check your email}` displays the reminder only for unverified users. Both `if` and `unless` evaluate the selected branch lazily, so an unused branch can contain an expensive handler.
