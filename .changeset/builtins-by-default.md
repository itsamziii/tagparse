---
"tagparse": major
---

Built-in tags such as `{if}`, `{each}` and `{upper}` now work without passing `builtinTags`. A tag in `tags` with the same name still wins, and setting a name to `undefined` in `tags` keeps it missing. Pass `builtins: false` to `render`, `renderAsync` or `Template#render` to allow only the tags in `tags`, which is the 2.x behavior. Passing `tags: { ...builtinTags, ...yours }` keeps working, so existing code needs no change unless it relied on a built-in name being missing, for example through `onMissingTag`.
