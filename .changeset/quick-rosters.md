---
"tagparse": patch
---

Speed up repeated synchronous rendering of plain variables, conditionals and simple lists. Compiled templates reuse their rendering steps, and simple rosters avoid creating a local scope for each item. On supported Node versions, ordinary arrays of strings can also skip JSON conversion.
