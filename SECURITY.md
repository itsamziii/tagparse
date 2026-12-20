# Security Policy

## Supported versions

| Version | Supported |
| ------- | --------- |
| `2.x`   | ✅        |
| `< 2.0` | ❌        |

Fixes land on the latest `2.x` line.

## Reporting a vulnerability

**Please do not open a public issue for security problems.**

Use GitHub's private vulnerability reporting:
**Security → Report a vulnerability** on the
[repository](https://github.com/itsamziii/tagparse/security/advisories/new).
If you can't use that, email **mohd.amaan1583@gmail.com**.

Include:

- affected version(s)
- a minimal reproduction (template source + the data/options passed to `render`)
- impact (what an attacker gains)

You'll get an acknowledgement within a few days. Once a fix is ready it ships as
a patch release and the advisory is published with credit, unless you prefer to
stay anonymous.

## Security model

tagparse makes a deliberate trust split:

- **Template source is semi-trusted.** Bots often let server admins write
  templates. Rendering caps output at `maxOutputLength` (100,000 characters by
  default) and loop items at `maxIterations` (10,000 by default), so nested
  `{each}` or repeated `{replace}` cannot expand output until it exhausts memory.
  Keep both limits on when you render templates you did not write, and lower
  them to match where the text goes. Custom tag handlers run your code, so keep
  their own work bounded. Parsing is bounded by `maxDepth`.
- **Variable values and tag arguments are untrusted.** These are the user data
  that flows through a trusted template. The renderer never re-parses them, never
  evaluates code, and blocks prototype-pollution paths (`__proto__`,
  `constructor`, `prototype`) in `pathResolver`.

### Output sinks are your responsibility

The library emits plain strings; it does not sanitize for any sink.

- **Discord:** since 3.0, interpolated values have `@everyone`, `@here`, user
  and role mentions escaped by default (`escapeMentions: false` turns it off).
  Wrap untrusted text in `{escape:...}` / `escapeDiscord()` to escape Markdown
  too, and send with `allowedMentions` to control who can be pinged.
- **HTML/DOM:** escape with `escapeHtml()` before `innerHTML`, and never paste
  rendered output into a `javascript:`/URL context without a scheme allowlist.
