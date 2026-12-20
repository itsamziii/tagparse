---
title: "Discord helper reference"
description: "Import discordTags and standalone formatting functions from tagparse/discord."
---

# Discord helper reference

Import discordTags and standalone formatting functions from tagparse/discord.

```ts
import { Template, builtinTags } from "tagparse";
import { discordTags } from "tagparse/discord";

const tpl = Template.compile(
    "Hi {mention:{userId}}, your role is {role:{roleId}}, " +
        "scheduled at {timestamp:{when}|R}. " +
        "Note: {escape:{userInput}}",
);

tpl.render({
    variables: {
        userId: "123456789012345678",
        roleId: "987654321098765432",
        when: "1700000000",
        userInput: "**@everyone — fake announcement**",
    },
    tags: { ...builtinTags, ...discordTags },
});
```

## Discord tags

| Tag                                  | Output                        |
| ------------------------------------ | ----------------------------- |
| `{mention:id}`                       | `<@id>`                       |
| `{channel:id}`                       | `<#id>`                       |
| `{role:id}`                          | `<@&id>`                      |
| `{emoji:name\|id}`                   | `<:name:id>`                  |
| `{animEmoji:name\|id}`               | `<a:name:id>`                 |
| `{timestamp:unix\|style}`            | `<t:unix:style>`              |
| `{bold:text}` / `{italic:text}`      | `**text**` / `*text*`         |
| `{underline:text}` / `{strike:text}` | `__text__` / `~~text~~`       |
| `{code:text}` / `{spoiler:text}`     | `` `text` `` / `\|\|text\|\|` |
| `{codeblock:lang\|text}`             | Fenced code block             |
| `{escape:text}`                      | Markdown- and mention-safe    |

## Standalone helpers

Since tagparse 3, interpolated values already have their pings escaped, so `{escape}` mostly adds Markdown escaping. Tag output is not escaped, so call these helpers inside custom tags that return user data. See [mentions and escaping](../discord/mentions).

`escapeDiscord(input)` returns a string with Markdown and mention escaping. `escapeDiscordMarkdown` and `escapeDiscordMentions` apply the respective transforms individually.

`truncate(input, max, ellipsis?)` returns a string limited by Unicode code points, including the suffix. The default suffix is `…`. Use `DISCORD_LIMITS.messageContent` for ordinary messages and [check embed totals separately](../discord/embeds).
