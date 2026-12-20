import { discordTags } from "../../../src/discord.ts";
import { builtinTags, RenderLimitError, Template } from "../../../src/index.ts";

self.onmessage = ({ data: [source, json] }) => {
    try {
        const variables = JSON.parse(json);
        if (
            !variables ||
            typeof variables !== "object" ||
            Array.isArray(variables)
        )
            throw Error("Enter a JSON object.");
        const template = Template.compile(source, { strict: true });
        // Stop a runaway template at the limit instead of rendering it whole.
        const output = template.render({
            variables,
            tags: { ...builtinTags, ...discordTags },
            maxOutputLength: 10_000,
        });
        self.postMessage(output);
    } catch (error) {
        if (!(error instanceof RenderLimitError))
            self.postMessage(error.message);
        else if (error.limit === "maxIterations")
            self.postMessage("Loops exceed 10,000 items.");
        else self.postMessage("Output exceeds 10,000 characters.");
    }
};
