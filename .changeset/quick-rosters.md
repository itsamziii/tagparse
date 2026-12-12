---
"tagparse": patch
---

Speed up synchronous `if`, `unless` and simple `each` templates. Loops that wrap a single `{it}` in literal text now avoid creating a local scope for every item.
