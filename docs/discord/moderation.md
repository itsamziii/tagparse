---
title: "Moderation log messages"
description: "Format a private Discord.js moderation log entry without pinging the member or moderator."
---

# Moderation log messages

Format a private Discord.js moderation log entry without pinging the member or moderator.

Pass an authorized log channel and the result of an already completed moderation action to this function.

```js
import { Template } from "tagparse";
import { discordTags, truncate } from "tagparse/discord";
const log = Template.compile("Warning for {userId} • {escape:{reason}}");
export async function recordWarning(channel, userId, reason) {
    const content = log.render({
        variables: { userId, reason: truncate(reason, 300) },
        tags: discordTags,
    });
    return channel.send({ content, allowedMentions: { parse: [] } });
}
```

## Keep logs private

Use a staff-only channel. Pass the minimum information the team needs. Keep permission checks in your bot and keep the log template under staff control.
