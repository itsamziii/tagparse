---
title: "Text formatting"
description: "Normalize labels, substitute text and choose default values with built-in string handlers."
---

# Text formatting

Normalize labels, substitute text and choose default values with built-in string handlers.

```js
import { Template, builtinTags } from "tagparse";
const label = Template.compile(
    "{upper:{trim:{team}}} • {default:{nick}|Guest}",
);
label.render({ variables: { team: " red " }, tags: builtinTags });
// RED • Guest
```

## Replace literal text

`{replace:a-b-c|-| / }` yields `a / b / c`. The search string is literal. For a regular expression, write a [custom handler](./custom-tags).

`default` tests truthiness, so it also replaces `"0"`. Use `onMissingVariable` when a zero score should stay visible.
