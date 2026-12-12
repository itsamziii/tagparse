// src/lib/discord/discord.ts
function escapeDiscordMarkdown(input) {
	return input.replace(/([*_~`|>\\])/g, "\\$1");
}
function escapeDiscordMentions(input) {
	return input.replace(/@(everyone|here)/g, "@​$1").replace(/<@!?(\d+)>/g, "<@​$1>").replace(/<@&(\d+)>/g, "<@&​$1>").replace(/<#(\d+)>/g, "<#​$1>");
}
function escapeDiscord(input) {
	return escapeDiscordMentions(escapeDiscordMarkdown(input));
}
function escapeDiscordPreservingCode(input) {
	return input.split(/(```[\s\S]*?```)/g).map((part, i) => {
		if (i % 2 === 1) return part;
		return part.split(/(`[^`\n]*`)/g).map((p, j) => j % 2 === 1 ? p : escapeDiscord(p)).join("");
	}).join("");
}
function escapeHtml(input) {
	return input.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll("\"", "&quot;").replaceAll("'", "&#39;");
}
const DISCORD_LIMITS = {
	messageContent: 2e3,
	embedTitle: 256,
	embedDescription: 4096,
	embedFieldName: 256,
	embedFieldValue: 1024,
	embedFooter: 2048,
	embedAuthorName: 256,
	embedTotal: 6e3
};
function truncate(input, max, ellipsis = "…") {
	if (!(max >= 1)) return "";
	const chars = Array.from(input);
	if (chars.length <= max) return input;
	const suffix = Array.from(ellipsis);
	if (suffix.length >= max) return suffix.slice(0, max).join("");
	const room = max - suffix.length;
	return chars.slice(0, room).join("") + ellipsis;
}
const mentionTag = (args) => {
	if (args.length !== 1 || !args[0]) return "";
	const id = args[0]?.trim();
	if (!/^\d{15,21}$/.test(id)) return "";
	return `<@${id}>`;
};
const channelTag = (args) => {
	if (args.length !== 1 || !args[0]) return "";
	const id = args[0]?.trim();
	if (!/^\d{15,21}$/.test(id)) return "";
	return `<#${id}>`;
};
const roleTag = (args) => {
	if (args.length !== 1 || !args[0]) return "";
	const id = args[0]?.trim();
	if (!/^\d{15,21}$/.test(id)) return "";
	return `<@&${id}>`;
};
const emojiTag = (args) => {
	if (args.length !== 2) return "";
	const [name, id] = args;
	if (!name || !id || !/^\d{15,21}$/.test(id.trim())) return "";
	return `<:${name}:${id.trim()}>`;
};
const animEmojiTag = (args) => {
	if (args.length !== 2) return "";
	const [name, id] = args;
	if (!name || !id || !/^\d{15,21}$/.test(id.trim())) return "";
	return `<a:${name}:${id.trim()}>`;
};
const timestampTag = (args) => {
	if (args.length < 1 || args.length > 2) return "";
	const ts = args[0]?.trim();
	if (!ts) return "";
	if (!/^\d+$/.test(ts)) return "";
	const style = args[1]?.trim();
	if (style && !/^[tTdDfFR]$/.test(style)) return `<t:${ts}>`;
	return style ? `<t:${ts}:${style}>` : `<t:${ts}>`;
};
const escapeTag = (args) => escapeDiscord(args[0] ?? "");
const boldTag = (args) => `**${args[0] ?? ""}**`;
const italicTag = (args) => `*${args[0] ?? ""}*`;
const underlineTag = (args) => `__${args[0] ?? ""}__`;
const strikeTag = (args) => `~~${args[0] ?? ""}~~`;
const codeTag = (args) => `\`${(args[0] ?? "").replaceAll("`", "​`")}\``;
const spoilerTag = (args) => `||${args[0] ?? ""}||`;
const codeblockTag = (args) => {
	if (args.length === 0 || args.length > 2) return "";
	const [a, b] = args.length === 2 ? args : ["", args[0]];
	return `\`\`\`${(a ?? "").replace(/[^\w-]/g, "")}\n${(b ?? "").replace(/`{3,}/g, (m) => [...m].join("​"))}\n\`\`\``;
};
const discordTags = {
	mention: mentionTag,
	channel: channelTag,
	role: roleTag,
	emoji: emojiTag,
	animEmoji: animEmojiTag,
	timestamp: timestampTag,
	escape: escapeTag,
	bold: boldTag,
	italic: italicTag,
	underline: underlineTag,
	strike: strikeTag,
	code: codeTag,
	spoiler: spoilerTag,
	codeblock: codeblockTag
};
export { DISCORD_LIMITS, animEmojiTag, boldTag, channelTag, codeTag, codeblockTag, discordTags, emojiTag, escapeDiscord, escapeDiscordMarkdown, escapeDiscordMentions, escapeDiscordPreservingCode, escapeHtml, escapeTag, italicTag, mentionTag, roleTag, spoilerTag, strikeTag, timestampTag, truncate, underlineTag };

