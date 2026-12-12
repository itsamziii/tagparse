---
title: "Event reminder"
description: "Send an event name with an automatically localized countdown."
---

# Event reminder

Send an event name with an automatically localized countdown.

```js
import { Template, builtinTags } from "tagparse";
import { discordTags } from "tagparse/discord";

const template = Template.compile(
    "{bold:{escape:{title}}} starts {timestamp:{when}|R}",
);
const content = template.render({
    variables: { title: "Game night", when: 1800000000 },
    tags: { ...builtinTags, ...discordTags },
});
console.log(content);
```

## Send with Discord.js

Replace the sample timestamp with a future Unix time in seconds. Use a scheduler in your bot to trigger delivery. With an existing text channel, send the rendered string without allowing pings.

```js
await channel.send({ content, allowedMentions: { parse: [] } });
```
