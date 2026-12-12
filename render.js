import { Template, builtinTags } from "./index.mjs";
import { discordTags } from "./discord.mjs";
self.onmessage = ({ data: [source, json] }) => {
	try {
		const variables = JSON.parse(json);
		if (!variables || typeof variables !== "object" || Array.isArray(variables))
			throw Error("Enter a JSON object.");
		const template = Template.compile(source, { strict: true });
		const output = template.render({
			variables,
			tags: { ...builtinTags, ...discordTags },
		});
		self.postMessage(
			output.length > 10000 ? "Output exceeds 10,000 characters." : output,
		);
	} catch (error) {
		self.postMessage(error.message);
	}
};
