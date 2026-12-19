# tagparse

## 2.2.0

### Minor Changes

- 5b2565f: Add render limits so a template cannot multiply its output until the bot runs out of memory. `render()` and `renderAsync()` accept `maxOutputLength` (default 100,000 characters) and `maxIterations` (default 10,000 `{each}` items per render, nested loops included). Going over either throws a `RenderLimitError`, which extends `RenderError` and names the limit and the innermost tag that hit it. `{replace}` checks its result size before building it. Pass `Infinity` to turn a limit off. Renders that produced more than 100,000 characters or looped over more than 10,000 items now throw unless you raise the limits.

## 2.1.1

### Patch Changes

- 2dbb8fe: Speed up repeated synchronous rendering of plain variables, conditionals and simple lists. Compiled templates reuse their rendering steps, and simple rosters avoid creating a local scope for each item. On supported Node versions, ordinary arrays of strings can also skip JSON conversion.

## 2.1.0

### Minor Changes

- 810c640: Reduce compilation memory use by reading code points and tokens on demand. Expose `Stream.codeUnitOffset` for slicing JavaScript strings while retaining code-point positions in diagnostics. Reduce temporary allocations when rendering plain placeholders and loops.

## 2.0.3

### Patch Changes

- 63e9e09: Keep Discord truncate() output within the requested code point limit even when the ellipsis alone would exceed it. Update the npm description and welcome message example.

## 2.0.2

### Patch Changes

- 3d2f8f5: Build with tsdown instead of tsup, unblocking TypeScript 7.
  
  TypeScript 7's `typescript` package no longer exports the JS compiler API, which
  broke tsup's bundled `rollup-plugin-dts` during declaration emit. tsdown uses
  rolldown + a TS7-aware dts plugin, so `pnpm run build` works again.
  
  The public API is unchanged and the published layout is the same; bundles are
  slightly smaller. Building tagparse now requires Node `^22.18.0 || >=24.11.0` —
  the package itself still supports Node >=18.

## 2.0.1

### Patch Changes

- 3614599: Fix `{each}` over array variables, and harden the Discord `codeblock` fence escape.

  - `{each:{items}|...}` now iterates real array values. Arrays reach the tag JSON-encoded by the renderer and are parsed back into items, so an array like `["a","b","c"]` renders as three items instead of the literal JSON string. Comma-separated string lists behave as before.
  - `codeblock` now neutralizes any run of three or more backticks. Previously six or more backticks could re-form a valid code fence, letting attacker-controlled text break out of the block.

## 2.0.0

### Major Changes

Complete rewrite. The entire API is new and incompatible with v1.

**Parser / AST**

- New Lexer → Parser → AST pipeline. Templates compile to an immutable node tree (`TextNode | VariableNode | TagNode`) with source spans for error reporting.
- `parse(source, options?)` returns `{ template, diagnostics }`. Diagnostics carry severity, message, span, and an optional hint.
- Strict mode (`{ strict: true }`) throws `AggregateParseError` on any parse error instead of silently degrading.
- Configurable delimiters (`tagStart`, `tagEnd`, `escapeChar`) and max nesting depth.
- O(n) lexer — previous implementation was O(n²).

**Rendering**

- `render(template, options)` — synchronous renderer.
- `renderAsync(template, options)` — async renderer; resolvers and tag handlers may return `Promise`.
- `Template` class facade: `Template.compile(source)` → `.render(options)` / `.renderAsync(options)`. Compile once, render many times.
- `variables` option accepts a resolver function or a plain record. Record values that are zero-arg functions are auto-invoked.
- `pathResolver(data)` — resolves dotted paths (`{member.name}`, `{items.0.value}`). Blocks prototype-pollution keys (`__proto__`, `constructor`, `prototype`).
- `onMissingVariable` and `onMissingTag` hooks for custom fallback behavior.

**Structural tags**

Tags whose arguments should not always be evaluated (e.g. `{if}`, `{each}`) are now `StructuralTagHandler`. The handler receives raw `ArgumentNode[]` and a `render` callback to evaluate any subset on demand. Works in both sync and async renderers.

**Built-in tags**

`if`, `unless`, `each`, `eq`, `ne`, `gt`, `lt`, `gte`, `lte`, `not`, `upper`, `lower`, `trim`, `length`, `replace`, `default`.

`{each:list|template|sep?}` iterates a comma-separated list with locals `{it}`, `{idx}`, `{idx1}`, `{first}`, `{last}`.

**Discord subpackage** (`tagparse/discord`)

Escape helpers: `escapeDiscordMarkdown`, `escapeDiscordMentions`, `escapeDiscord`, `escapeDiscordPreservingCode`, `escapeHtml`.

Discord tags: `mention`, `channel`, `role`, `emoji`, `animEmoji`, `timestamp`, `escape`, `bold`, `italic`, `underline`, `strike`, `code`, `spoiler`, `codeblock`.

Utilities: `truncate(input, max)` (code-point-aware), `DISCORD_LIMITS` constants.

**Visitor API**

`walk(nodes, visitor)` — depth-first traversal with `enter` / `leave` hooks and `"skip"` / `"stop"` signals.
`findNodes`, `collectVariableNames`, `collectTagNames` — convenience helpers built on `walk`.

**Error types**

`TagParseError` (base), `StrictModeError`, `MaxDepthError`, `RenderError`, `AggregateParseError`.

**Output**

Dual ESM (`dist/esm`) and CJS (`dist/cjs`) with full `.d.ts` declarations. Exports map includes `tagparse` and `tagparse/discord`.

## 0.1.0

### Minor Changes

- a76b08b: Remove support for CJS

## 0.0.2

### Patch Changes

- 366dfe0: update lint script
- 356e149: minor repo changes
- 3033099: init commit
