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

## Separate formatting from delivery

The mention tag formats an ID. Discord’s `allowedMentions` controls notifications. The example suppresses pings even if the template contains a literal mention. To allow just one user, see [welcome messages](./welcome-messages). Treat arbitrary templates as untrusted and restrict the data and handlers they can access.
