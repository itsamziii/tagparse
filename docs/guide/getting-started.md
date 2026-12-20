---
title: "Getting started with tagparse"
description: "Install tagparse and render a Discord welcome message with Node.js, JavaScript or TypeScript."
---

# Getting started with tagparse

Install tagparse and render a Discord welcome message with Node.js, JavaScript or TypeScript.

```bash
npm install tagparse
```

Requires Node 20+. Pure ES2022. ESM and CommonJS both supported.

## Render a Discord welcome message

Save this as `welcome.mjs` and run `node welcome.mjs`. No bot token is needed.

```ts
import { Template, builtinTags } from "tagparse";
import { discordTags } from "tagparse/discord";

const tpl = Template.compile(
    "Welcome {mention:{userId}}! You have {if:{premium}|⭐ premium access|a basic plan}.",
);

const message = tpl.render({
    variables: {
        userId: "123456789012345678",
        premium: "true",
    },
    tags: { ...builtinTags, ...discordTags },
});

console.log(message);
// → "Welcome <@123456789012345678>! You have ⭐ premium access."
```

## Compile once

Keep `tpl` outside the event handler. Call `render` each time a member joins with their own ID and plan. Variables are scoped to a single render. Values can't ping anyone, so a member named `@everyone` stays plain text, and [render limits](../api/parse-and-render#render-limits) stop a runaway template. For CommonJS, replace the imports with `require("tagparse")` and `require("tagparse/discord")`.

Try changing `premium` to `"false"`. The output should end with “a basic plan.” [Try a condition in the playground](../playground) or [connect a bot](../discord/welcome-messages).
