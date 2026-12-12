---
title: "Discord timestamps"
description: "Render relative reminders and localized dates with the timestamp tag."
---

# Discord timestamps

Render relative reminders and localized dates with the timestamp tag.

```js
import { Template } from "tagparse";
import { discordTags } from "tagparse/discord";
const template = Template.compile(
    "Starts {timestamp:{when}|F} ({timestamp:{when}|R})",
);
const when = Math.floor(Date.now() / 1000) + 3600;
const content = template.render({ variables: { when }, tags: discordTags });
```

## Choose a display style

`F` includes a full date and time. `R` shows a relative phrase such as “in an hour”. Use `t` for a short time or `D` for a long date. The playground shows Discord’s wire format. Discord clients localize the result.

A date thousands of years ahead usually means you supplied milliseconds. Convert to whole seconds once.
