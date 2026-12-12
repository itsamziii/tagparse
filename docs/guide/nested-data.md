---
title: "Nested variables and pathResolver"
description: "Resolve properties and array indices from a JavaScript object without flattening every key."
---

# Nested variables and pathResolver

Resolve properties and array indices from a JavaScript object without flattening every key.

For dotted paths like `{member.proper}` or `{guild.id}`, use `pathResolver`:

```ts
import { Template, pathResolver } from "tagparse";

const tpl = Template.compile("Hi {member.proper}, you're in {guild.name}!");

tpl.render({
    variables: pathResolver({
        member: { proper: "Alice#1234" },
        guild: { name: "My Server" },
    }),
});
// → "Hi Alice#1234, you're in My Server!"
```

`pathResolver` walks the data object segment by segment. Array indexing works too (`{items.0.name}`). Zero-arg functions are auto-invoked, so lazy values like `{ user: () => fetchUser() }` are supported. Prototype-pollution paths (`__proto__`, `constructor`, `prototype`) are refused.

## Choose what to expose

Pass a small object with only the values a template may read. Avoid giving templates a whole Discord client or database record. A missing path produces an empty string by default. Use `onMissingVariable` to supply a fallback or flag a typo.
