---
title: "Leaderboard template"
description: "Number a list of players and render one row per line."
---

# Leaderboard template

Number a list of players and render one row per line.

```js
import { Template, builtinTags } from "tagparse";
import { discordTags } from "tagparse/discord";

const template = Template.compile("{each:{players}|{idx1}. {escape:{it}}|\n}");
const content = template.render({
    variables: { players: ["Mira", "Kai", "Noor"] },
    tags: { ...builtinTags, ...discordTags },
});
console.log(content);
```

## Send with Discord.js

Sort the names by score before rendering. Slice the list to a fixed number of entries to keep the message short. With an existing text channel, send the rendered string without allowing pings.

```js
await channel.send({ content, allowedMentions: { parse: [] } });
```
