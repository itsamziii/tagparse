---
"tagparse": minor
---

Add render limits so a template cannot multiply its output until the bot runs out of memory. `render()` and `renderAsync()` accept `maxOutputLength` (default 100,000 characters) and `maxIterations` (default 10,000 `{each}` items per render, nested loops included). Going over either throws a `RenderLimitError`, which extends `RenderError` and names the limit and the innermost tag that hit it. `{replace}` checks its result size before building it. Pass `Infinity` to turn a limit off. Renders that produced more than 100,000 characters or looped over more than 10,000 items now throw unless you raise the limits.
