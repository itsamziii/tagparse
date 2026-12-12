---
"tagparse": minor
---

Reduce compilation memory use by reading code points and tokens on demand. Expose `Stream.codeUnitOffset` for slicing JavaScript strings while retaining code-point positions in diagnostics. Reduce temporary allocations when rendering plain placeholders and loops.
