---
title: "Mentions and escaping"
description: "Choose who can receive a Discord ping and keep user-provided display text separate from intentional mentions."
---

# Mentions and escaping

Choose who can receive a Discord ping and keep user-provided display text separate from intentional mentions.

```js
import { Template } from "tagparse";
import { discordTags } from "tagparse/discord";

const quote = Template.compile("{mention:{id}} wrote {escape:{text}}");
const content = quote.render({
    variables: { id: "123456789012345678", text: "**hello** @everyone" },
    tags: discordTags,
});
await channel.send({ content, allowedMentions: { parse: [] } });
```

## Values never ping

Every value a render interpolates, from `variables`, a resolver, `pathResolver` or an `{each}` item, has its pings escaped with a zero-width space after the `@`. That covers `@everyone`, `@here`, `<@id>`, `<@!id>` and `<@&id>`, so a member who names themselves `@everyone` cannot ping the server through your welcome message.

```js
const tpl = Template.compile("Welcome {name}!");
tpl.render({ variables: { name: "@everyone" } });
// "Welcome @\u200Beveryone!" shows as "Welcome @everyone!" and pings no one
```

Two values side by side cannot build a mention either, so `{first}{last}` with `@every` and `one` stays harmless. Ordinary text such as `mira@example.com` is left as it is.

Some things are not escaped:

- Text written in the template, such as a literal `@everyone`.
- Output of tags, including `{mention:id}`, `{role:id}` and your own handlers. A custom tag that returns user data should escape it with `escapeDiscordMentions()`.
- A value placed right after an `@` written in the template, such as `@{name}` with the name `everyone`. Write `{mention:{id}}` instead.
- Values that `onMissingVariable` returns.

Because the zero-width space is part of the value, `{length}` counts it and `{eq}` sees it.

To get the tagparse 2.x behavior, pass `escapeMentions: false`. Do this only when a value is meant to hold a ready-made mention, and limit who can be pinged with `allowedMentions`.

```js
tpl.render({
    variables: { name: "<@123456789012345678>" },
    escapeMentions: false,
});
```

## Separate formatting from delivery

The mention tag formats an ID. Discord’s `allowedMentions` controls notifications. The example suppresses pings even if the template contains a literal mention. To allow just one user, see [welcome messages](./welcome-messages). Treat arbitrary templates as untrusted and restrict the data and handlers they can access.
