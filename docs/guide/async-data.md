---
title: "Asynchronous rendering"
description: "Use renderAsync to resolve data from promises inside a tag handler."
---

# Asynchronous rendering

Use renderAsync to resolve data from promises inside a tag handler.

```js
import { Template } from "tagparse";
const greeting = Template.compile("Hi {profile:{id}}!");
const profiles = new Map([["42", "Mira"]]);
const message = await greeting.renderAsync({
    variables: { id: "42" },
    tags: { profile: async ([id]) => profiles.get(id) ?? "Guest" },
});
// Hi Mira!
```

## Connect a real lookup

Replace the map lookup with an awaited service call. Catch rejected requests where you can decide whether to retry, fall back to a display name or skip the message. Fetch repeated values once before a loop to avoid a request per item.
