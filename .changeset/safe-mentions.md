---
"tagparse": major
---

Escape Discord mentions in interpolated values by default. Values from `variables`, resolvers, `pathResolver` and `{each}` items get a zero-width space after any `@` that could ping, so `@everyone`, `@here`, `<@id>`, `<@!id>` and `<@&id>` in data no longer notify anyone, including when two values sit next to each other. Mentions written in the template, the `{mention}` and `{role}` tags and other tag output are unchanged. If your bot passes ready-made mentions as values, use `{mention:{id}}` instead or render with `escapeMentions: false` to keep the 2.x behavior. The new `RenderSafety` type describes the option.
