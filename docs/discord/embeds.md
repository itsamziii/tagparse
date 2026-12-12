---
title: "Discord embed templates"
description: "Render an embed description with tagparse and send it through a Discord.js text channel."
---

# Discord embed templates

Render an embed description with tagparse and send it through a Discord.js text channel.

```js
import { Template } from "tagparse";
import { discordTags, DISCORD_LIMITS, truncate } from "tagparse/discord";

const card = Template.compile("Host • {escape:{host}}");
const text = card.render({ variables: { host: "June" }, tags: discordTags });
const description = truncate(text, DISCORD_LIMITS.embedDescription);
await channel.send({ embeds: [{ title: "Game night", description }] });
```

## Check the combined size

Use an existing channel where the bot has Embed Links permission. Each title allows 256 characters and a description allows 4,096. Check the combined 6,000-character limit across all embeds in the message. Truncating raw Markdown can cut a link or formatting marker, so shorten long inputs before adding markup.
