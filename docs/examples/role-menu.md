---
title: "Role menu"
description: "List Discord roles without pinging everyone who holds them."
---

# Role menu

List Discord roles without pinging everyone who holds them.

```js
import { Template, builtinTags } from "tagparse";
import { discordTags } from "tagparse/discord";

const template = Template.compile(
    "Choose a role • {each:{ids}|{role:{it}}| / }",
);
const content = template.render({
    variables: { ids: ["123456789012345678", "987654321098765432"] },
    tags: { ...builtinTags, ...discordTags },
});
console.log(content);
```

## Send with Discord.js

Supply IDs from your server as strings. The template displays choices. Attach a Discord.js select menu and handle permissions separately to assign roles. With an existing text channel, send the rendered string without allowing pings.

```js
await channel.send({ content, allowedMentions: { parse: [] } });
```
