---
title: "Discord.js welcome messages"
description: "Send a personalized greeting when a member joins a Discord server."
---

# Discord.js welcome messages

Send a personalized greeting when a member joins a Discord server.

Install `npm install discord.js@14 tagparse`. Use a Node.js version supported by your discord.js release. Enable the Server Members Intent in the Discord Developer Portal and include `GatewayIntentBits.GuildMembers` and `GatewayIntentBits.Guilds` when creating your client.

## Attach a join handler

Add this to a bot with an existing `client`. Keep snowflakes as strings to preserve every digit.

```js
import { Template } from "tagparse";
import { discordTags } from "tagparse/discord";

const welcome = Template.compile(
    "Welcome {mention:{id}} to {escape:{server}}!",
);
client.on("guildMemberAdd", (member) => {
    const channel = member.guild.systemChannel;
    if (!channel) return;
    const content = welcome.render({
        variables: { id: member.id, server: member.guild.name },
        tags: discordTags,
    });
    channel
        .send({ content, allowedMentions: { parse: [], users: [member.id] } })
        .catch(console.error);
});
```

If the event fires without a greeting, check the server’s system channel and the bot’s View Channel and Send Messages permissions. For a richer greeting, [build an embed](./embeds).
