// src/types.ts
const TokenKind = {
	Text: "Text",
	TagStart: "TagStart",
	TagEnd: "TagEnd",
	Colon: "Colon",
	Pipe: "Pipe",
	Escape: "Escape",
	EOF: "EOF"
};
const NodeKind = {
	Text: "Text",
	Variable: "Variable",
	Tag: "Tag",
	Argument: "Argument"
};
// src/lib/errors/Errors.ts
function formatPosition(p) {
	return `line ${p.line}, column ${p.column}`;
}
var TagParseError = class extends Error {
	position;
	span;
	hint;
	constructor(message, options) {
		const where = options?.span?.start ?? options?.position;
		const full = where ? `${message} (at ${formatPosition(where)})` : message;
		super(full, options?.cause ? { cause: options.cause } : void 0);
		this.name = "TagParseError";
		if (options?.position) this.position = options.position;
		if (options?.span) this.span = options.span;
		if (options?.hint) this.hint = options.hint;
		if ("captureStackTrace" in Error && typeof Error.captureStackTrace === "function") Error.captureStackTrace(this, this.constructor);
	}
};
var StrictModeError = class extends TagParseError {
	constructor(message, options) {
		super(message, options);
		this.name = "StrictModeError";
	}
};
var RenderError = class extends TagParseError {
	tagName;
	constructor(message, options) {
		super(message, options);
		this.name = "RenderError";
		if (options?.tagName) this.tagName = options.tagName;
	}
};
var MaxDepthError = class extends TagParseError {
	constructor(depth, span) {
		super(`Maximum nesting depth (${depth}) exceeded`, span ? { span } : void 0);
		this.name = "MaxDepthError";
	}
};
var AggregateParseError = class extends TagParseError {
	diagnostics;
	constructor(diagnostics) {
		const first = diagnostics[0];
		const opts = first ? {
			span: first.span,
			...first.hint !== void 0 ? { hint: first.hint } : {}
		} : void 0;
		const message = diagnostics.length > 1 ? `Parse failed (${diagnostics.length} errors): ${first?.message ?? ""}` : first?.message ?? "Parse failed";
		super(message, opts);
		this.name = "AggregateParseError";
		this.diagnostics = diagnostics;
	}
};
function isStructural(h) {
	return typeof h === "object" && h !== null && h.structural === true;
}
function defineStructuralTag(handle) {
	return {
		structural: true,
		handle
	};
}
function render(template, options = {}) {
	const data = options.data ?? {};
	const resolver = normalizeResolver(options.variables);
	const tags = options.tags ?? {};
	const ctx = {
		data,
		locals: /* @__PURE__ */ new Map(),
		depth: 0
	};
	return renderNodes(template.nodes, ctx, resolver, tags, options);
}
function renderNodes(nodes, ctx, resolver, tags, options) {
	if (ctx.depth > 64) throw new RenderError(`Render depth exceeded 64`);
	let out = "";
	for (const node of nodes) out += renderNode(node, ctx, resolver, tags, options);
	return out;
}
function renderNode(node, ctx, resolver, tags, options) {
	switch (node.kind) {
		case NodeKind.Text: return node.value;
		case NodeKind.Variable: {
			const fromLocals = ctx.locals.get(node.name);
			if (fromLocals !== void 0) return stringify(fromLocals);
			if (resolver) {
				const v = resolver(node.name, ctx);
				if (v !== void 0 && v !== null) return stringify(v);
			}
			return options.onMissingVariable?.(node.name, ctx) ?? "";
		}
		case NodeKind.Tag: return renderTag(node, ctx, resolver, tags, options);
	}
}
function renderTag(node, ctx, resolver, tags, options) {
	const handler = tags[node.name];
	if (!handler) {
		const evaledArgs = node.args.map((a) => renderArg(a, ctx, resolver, tags, options));
		return options.onMissingTag?.(node.name, evaledArgs, ctx) ?? "";
	}
	try {
		if (isStructural(handler)) {
			const renderArgFn = (arg, locals) => {
				const argCtx = locals ? withLocals(ctx, locals) : {
					...ctx,
					depth: ctx.depth + 1
				};
				return renderNodes(arg.nodes, argCtx, resolver, tags, options);
			};
			const result = handler.handle(node.args, ctx, renderArgFn);
			if (result && typeof result.then === "function") throw new RenderError(`Tag '${node.name}' returned a Promise; use renderAsync() for async tags.`, {
				tagName: node.name,
				span: node.span
			});
			return stringify(result);
		}
		const result = handler(node.args.map((a) => renderArg(a, ctx, resolver, tags, options)), ctx);
		if (result && typeof result.then === "function") throw new RenderError(`Tag '${node.name}' returned a Promise; use renderAsync() for async tags.`, {
			tagName: node.name,
			span: node.span
		});
		return stringify(result);
	} catch (err) {
		if (err instanceof RenderError) throw err;
		throw new RenderError(`Tag '${node.name}' threw during render: ${err.message}`, {
			tagName: node.name,
			span: node.span,
			cause: err
		});
	}
}
function renderArg(arg, ctx, resolver, tags, options) {
	return renderNodes(arg.nodes, {
		...ctx,
		depth: ctx.depth + 1
	}, resolver, tags, options);
}
function normalizeResolver(v) {
	if (!v) return void 0;
	if (typeof v === "function") return v;
	return (name) => {
		if (!Object.hasOwn(v, name)) return void 0;
		const value = v[name];
		if (value === void 0) return void 0;
		if (typeof value === "function") {
			if (value.length === 0) try {
				return value();
			} catch {
				return;
			}
			return;
		}
		return value;
	};
}
function stringify(v) {
	if (v === null || v === void 0) return "";
	const t = typeof v;
	if (t === "string") return v;
	if (t === "number" || t === "boolean") return String(v);
	if (t === "bigint") return v.toString();
	if (t === "function" || t === "symbol") return "";
	if (t !== "object") return "";
	if (v instanceof Date) return v.toISOString();
	try {
		return JSON.stringify(v) ?? "";
	} catch {
		return "";
	}
}
function withLocals(ctx, locals) {
	const merged = new Map(ctx.locals);
	for (const [k, val] of Object.entries(locals)) merged.set(k, val);
	return {
		...ctx,
		locals: merged,
		depth: ctx.depth + 1
	};
}
// src/lib/compiler/RenderAsync.ts
async function renderAsync(template, options = {}) {
	const data = options.data ?? {};
	const resolver = normalizeResolver(options.variables);
	const tags = options.tags ?? {};
	const ctx = {
		data,
		locals: /* @__PURE__ */ new Map(),
		depth: 0
	};
	return renderNodesAsync(template.nodes, ctx, resolver, tags, options);
}
async function renderNodesAsync(nodes, ctx, resolver, tags, options) {
	if (ctx.depth > 64) throw new RenderError(`Render depth exceeded 64`);
	const parts = [];
	for (const node of nodes) parts.push(await renderNodeAsync(node, ctx, resolver, tags, options));
	return parts.join("");
}
async function renderNodeAsync(node, ctx, resolver, tags, options) {
	switch (node.kind) {
		case NodeKind.Text: return node.value;
		case NodeKind.Variable: {
			const fromLocals = ctx.locals.get(node.name);
			if (fromLocals !== void 0) return stringify(fromLocals);
			if (resolver) {
				const v = await resolver(node.name, ctx);
				if (v !== void 0 && v !== null) return stringify(v);
			}
			return options.onMissingVariable?.(node.name, ctx) ?? "";
		}
		case NodeKind.Tag: return renderTagAsync(node, ctx, resolver, tags, options);
	}
}
async function renderTagAsync(node, ctx, resolver, tags, options) {
	const handler = tags[node.name];
	if (!handler) {
		const evaledArgs = [];
		for (const a of node.args) evaledArgs.push(await renderArgAsync(a, ctx, resolver, tags, options));
		return options.onMissingTag?.(node.name, evaledArgs, ctx) ?? "";
	}
	try {
		if (isStructural(handler)) {
			const renderArgFn = async (arg, locals) => {
				const childCtx = locals ? withLocals(ctx, locals) : {
					...ctx,
					depth: ctx.depth + 1
				};
				return renderNodesAsync(arg.nodes, childCtx, resolver, tags, options);
			};
			return stringify(await handler.handle(node.args, ctx, renderArgFn));
		}
		const eagerArgs = [];
		for (const a of node.args) eagerArgs.push(await renderArgAsync(a, ctx, resolver, tags, options));
		return stringify(await handler(eagerArgs, ctx));
	} catch (err) {
		if (err instanceof RenderError) throw err;
		throw new RenderError(`Tag '${node.name}' threw during render: ${err.message}`, {
			tagName: node.name,
			span: node.span,
			cause: err
		});
	}
}
async function renderArgAsync(arg, ctx, resolver, tags, options) {
	return renderNodesAsync(arg.nodes, {
		...ctx,
		depth: ctx.depth + 1
	}, resolver, tags, options);
}
// src/lib/lexer/Stream.ts
var Stream = class {
	codePoints;
	index = 0;
	line = 1;
	column = 1;
	constructor(input) {
		this.codePoints = new Array(input.length);
		let written = 0;
		for (const ch of input) {
			const cp = ch.codePointAt(0);
			if (cp === void 0) continue;
			this.codePoints[written++] = cp;
		}
		if (written !== this.codePoints.length) this.codePoints.length = written;
	}
	get length() {
		return this.codePoints.length;
	}
	get position() {
		return {
			line: this.line,
			column: this.column,
			offset: this.index
		};
	}
	peek(offset = 0) {
		const i = this.index + offset;
		return this.codePoints[i] ?? -1;
	}
	matches(chars) {
		if (this.index + chars.length > this.codePoints.length) return false;
		for (let i = 0; i < chars.length; i++) if (this.codePoints[this.index + i] !== chars[i]) return false;
		return true;
	}
	advance() {
		if (this.index >= this.codePoints.length) return -1;
		const cp = this.codePoints[this.index];
		if (cp === void 0) return -1;
		this.index++;
		if (cp === 10) {
			this.line++;
			this.column = 1;
		} else this.column++;
		return cp;
	}
	advanceN(n) {
		let out = "";
		for (let i = 0; i < n; i++) {
			const cp = this.advance();
			if (cp === -1) break;
			out += String.fromCodePoint(cp);
		}
		return out;
	}
	eof() {
		return this.index >= this.codePoints.length;
	}
};
// src/lib/lexer/Lexer.ts
const DEFAULT_TAG_START = "{";
const DEFAULT_TAG_END = "}";
const DEFAULT_ESCAPE = "\\";
function requiredCodePoint(value) {
	const cp = value.codePointAt(0);
	if (cp === void 0) throw new Error("Expected non-empty string for code point extraction");
	return cp;
}
var Lexer = class {
	input;
	tagStart;
	tagEnd;
	escapeChar;
	tagStartCps;
	tagEndCps;
	escapeCp;
	constructor(input, options = {}) {
		this.input = input;
		this.tagStart = options.tagStart ?? DEFAULT_TAG_START;
		this.tagEnd = options.tagEnd ?? DEFAULT_TAG_END;
		this.escapeChar = options.escapeChar ?? DEFAULT_ESCAPE;
		if (this.tagStart.length === 0) throw new Error("tagStart cannot be empty");
		if (this.tagEnd.length === 0) throw new Error("tagEnd cannot be empty");
		if (this.escapeChar.length !== 1) throw new Error("escapeChar must be exactly one character");
		this.tagStartCps = [...this.tagStart].map((c) => requiredCodePoint(c));
		this.tagEndCps = [...this.tagEnd].map((c) => requiredCodePoint(c));
		this.escapeCp = requiredCodePoint(this.escapeChar);
	}
	*[Symbol.iterator]() {
		const stream = new Stream(this.input);
		let tagDepth = 0;
		while (!stream.eof()) {
			const start = stream.position;
			const cp = stream.peek();
			if (cp === this.escapeCp) {
				stream.advance();
				if (stream.eof()) {
					yield textToken(this.escapeChar, start, stream.position);
					break;
				}
				const escapedStart = stream.position;
				const escaped = stream.advance();
				yield textToken(String.fromCodePoint(escaped), escapedStart, stream.position);
				continue;
			}
			if (stream.matches(this.tagStartCps)) {
				const value = stream.advanceN(this.tagStartCps.length);
				yield {
					kind: TokenKind.TagStart,
					value,
					span: spanOf(start, stream.position)
				};
				tagDepth++;
				continue;
			}
			if (tagDepth > 0 && stream.matches(this.tagEndCps)) {
				const value = stream.advanceN(this.tagEndCps.length);
				yield {
					kind: TokenKind.TagEnd,
					value,
					span: spanOf(start, stream.position)
				};
				tagDepth--;
				continue;
			}
			if (tagDepth > 0) {
				if (cp === 58) {
					stream.advance();
					yield {
						kind: TokenKind.Colon,
						value: ":",
						span: spanOf(start, stream.position)
					};
					continue;
				}
				if (cp === 124) {
					stream.advance();
					yield {
						kind: TokenKind.Pipe,
						value: "|",
						span: spanOf(start, stream.position)
					};
					continue;
				}
			}
			const runStart = stream.position;
			let run = "";
			while (!stream.eof()) {
				const c = stream.peek();
				if (c === this.escapeCp) break;
				if (stream.matches(this.tagStartCps)) break;
				if (tagDepth > 0) {
					if (stream.matches(this.tagEndCps)) break;
					if (c === 58 || c === 124) break;
				}
				stream.advance();
				run += String.fromCodePoint(c);
			}
			if (run.length > 0) yield textToken(run, runStart, stream.position);
		}
		yield {
			kind: TokenKind.EOF,
			value: "",
			span: {
				start: stream.position,
				end: stream.position
			}
		};
	}
};
function textToken(value, start, end) {
	return {
		kind: TokenKind.Text,
		value,
		span: {
			start,
			end
		}
	};
}
function spanOf(start, end) {
	return {
		start,
		end
	};
}
// src/lib/parser/Parser.ts
const DEFAULT_MAX_DEPTH = 32;
const EMPTY_SPAN = {
	start: {
		line: 1,
		column: 1,
		offset: 0
	},
	end: {
		line: 1,
		column: 1,
		offset: 0
	}
};
function parse(input, options = {}) {
	const strict = options.strict ?? false;
	const maxDepth = options.maxDepth ?? DEFAULT_MAX_DEPTH;
	const lexer = new Lexer(input, options);
	const tokens = [...lexer];
	const diagnostics = [];
	const nodes = parseNodes(tokens, { i: 0 }, diagnostics, 0, maxDepth, false, lexer);
	if (strict) {
		const errors = diagnostics.filter((d) => d.severity === "error");
		if (errors.length > 0) throw new AggregateParseError(errors);
	}
	return {
		template: {
			nodes,
			source: input
		},
		diagnostics
	};
}
function parseNodes(tokens, cursor, diagnostics, depth, maxDepth, inTag, lexer) {
	if (depth > maxDepth) {
		const tok = tokens[cursor.i] ?? tokens.at(-1);
		if (!tok) throw new MaxDepthError(maxDepth, EMPTY_SPAN);
		throw new MaxDepthError(maxDepth, tok.span);
	}
	const out = [];
	while (cursor.i < tokens.length) {
		const tok = tokens[cursor.i];
		if (!tok) break;
		if (tok.kind === TokenKind.EOF) break;
		if (inTag && (tok.kind === TokenKind.Pipe || tok.kind === TokenKind.TagEnd)) break;
		if (tok.kind === TokenKind.TagStart) {
			const tagNode = parseTag(tokens, cursor, diagnostics, depth, maxDepth, lexer);
			if (tagNode === null) pushText(out, tok.value, tok.span);
			else if (tagNode.kind === NodeKind.Text) pushText(out, tagNode.value, tagNode.span);
			else out.push(tagNode);
			continue;
		}
		if (tok.kind === TokenKind.Text) {
			pushText(out, tok.value, tok.span);
			cursor.i++;
			continue;
		}
		pushText(out, tok.value, tok.span);
		cursor.i++;
	}
	return out;
}
function parseTag(tokens, cursor, diagnostics, depth, maxDepth, lexer) {
	const startTok = tokens[cursor.i];
	if (!startTok) return null;
	cursor.i++;
	let name = "";
	let nameEnd = null;
	let sawColon = false;
	let sawEnd = false;
	while (cursor.i < tokens.length) {
		const t = tokens[cursor.i];
		if (!t) break;
		if (t.kind === TokenKind.EOF) break;
		if (t.kind === TokenKind.TagEnd) {
			sawEnd = true;
			break;
		}
		if (t.kind === TokenKind.Colon) {
			sawColon = true;
			break;
		}
		if (t.kind === TokenKind.Pipe) {
			diagnostics.push({
				severity: "error",
				message: "Unexpected '|' in tag name",
				span: t.span,
				hint: "Did you mean ':' to start arguments?"
			});
			return recoverTagAsText(startTok, tokens, cursor);
		}
		if (t.kind === TokenKind.TagStart) {
			diagnostics.push({
				severity: "error",
				message: "Tag started inside a tag name",
				span: t.span,
				hint: "Tag names cannot contain another tag. Close the outer tag first."
			});
			return recoverTagAsText(startTok, tokens, cursor);
		}
		name += t.value;
		nameEnd = t.span;
		cursor.i++;
	}
	if (!sawColon && !sawEnd) {
		diagnostics.push({
			severity: "error",
			message: "Unclosed tag",
			span: startTok.span,
			hint: `Expected '${lexer.tagEnd}' to close the tag.`
		});
		const lastSpan = nameEnd ?? startTok.span;
		return {
			kind: NodeKind.Text,
			value: lexer.tagStart + name,
			span: {
				start: startTok.span.start,
				end: lastSpan.end
			}
		};
	}
	if (sawEnd) {
		const endTok = tokens[cursor.i];
		if (!endTok) return {
			kind: NodeKind.Variable,
			name,
			span: {
				start: startTok.span.start,
				end: startTok.span.end
			}
		};
		cursor.i++;
		if (name.length === 0) {
			diagnostics.push({
				severity: "warning",
				message: "Empty tag",
				span: {
					start: startTok.span.start,
					end: endTok.span.end
				},
				hint: "Empty tags are ignored."
			});
			return {
				kind: NodeKind.Text,
				value: "",
				span: {
					start: startTok.span.start,
					end: endTok.span.end
				}
			};
		}
		return {
			kind: NodeKind.Variable,
			name,
			span: {
				start: startTok.span.start,
				end: endTok.span.end
			}
		};
	}
	const colonTok = tokens[cursor.i];
	if (!colonTok) return recoverTagAsText(startTok, tokens, cursor);
	cursor.i++;
	if (name.length === 0) {
		diagnostics.push({
			severity: "error",
			message: "Tag must have a name before ':'",
			span: colonTok.span
		});
		return recoverTagAsText(startTok, tokens, cursor);
	}
	const args = [];
	let closed = false;
	let endTokSpan = colonTok.span;
	while (cursor.i < tokens.length) {
		const argToken = tokens[cursor.i];
		if (!argToken) break;
		const argStart = argToken.span;
		const argNodes = parseNodes(tokens, cursor, diagnostics, depth + 1, maxDepth, true, lexer);
		const next = tokens[cursor.i];
		if (!next || next.kind === TokenKind.EOF) {
			diagnostics.push({
				severity: "error",
				message: "Unclosed tag",
				span: startTok.span,
				hint: `Expected '${lexer.tagEnd}' to close '${name}'.`
			});
			const argEnd = argNodes.length > 0 ? argNodes[argNodes.length - 1]?.span.end ?? argStart.end : argStart.end;
			args.push({
				kind: NodeKind.Argument,
				nodes: argNodes,
				span: {
					start: argStart.start,
					end: argEnd
				}
			});
			return {
				kind: NodeKind.Tag,
				name,
				args,
				span: {
					start: startTok.span.start,
					end: argEnd
				}
			};
		}
		const argEnd = next.span.start;
		args.push({
			kind: NodeKind.Argument,
			nodes: argNodes,
			span: {
				start: argStart.start,
				end: argEnd
			}
		});
		if (next.kind === TokenKind.TagEnd) {
			cursor.i++;
			closed = true;
			endTokSpan = next.span;
			break;
		}
		if (next.kind === TokenKind.Pipe) {
			cursor.i++;
			continue;
		}
		break;
	}
	if (!closed) diagnostics.push({
		severity: "error",
		message: "Unclosed tag",
		span: startTok.span
	});
	return {
		kind: NodeKind.Tag,
		name,
		args,
		span: {
			start: startTok.span.start,
			end: endTokSpan.end
		}
	};
}
function recoverTagAsText(startTok, tokens, cursor) {
	let text = startTok.value;
	let endSpan = startTok.span;
	while (cursor.i < tokens.length) {
		const t = tokens[cursor.i];
		if (!t) break;
		if (t.kind === TokenKind.EOF) break;
		text += t.value;
		endSpan = t.span;
		cursor.i++;
		if (t.kind === TokenKind.TagEnd) break;
	}
	return {
		kind: NodeKind.Text,
		value: text,
		span: {
			start: startTok.span.start,
			end: endSpan.end
		}
	};
}
function pushText(out, value, span) {
	if (value.length === 0) return;
	const last = out[out.length - 1];
	if (last && last.kind === NodeKind.Text) {
		const merged = {
			kind: NodeKind.Text,
			value: last.value + value,
			span: {
				start: last.span.start,
				end: span.end
			}
		};
		out[out.length - 1] = merged;
		return;
	}
	out.push({
		kind: NodeKind.Text,
		value,
		span
	});
}
// src/lib/visitor/Visitor.ts
function walk(nodes, visitor) {
	walkInner(nodes, visitor, null, 0, { stopped: false });
}
function walkInner(nodes, visitor, parent, depth, state) {
	for (let i = 0; i < nodes.length; i++) {
		if (state.stopped) return;
		const node = nodes[i];
		if (!node) continue;
		const ctx = {
			parent,
			depth,
			index: i
		};
		const enterResult = visitor.enter?.(node, ctx);
		if (enterResult === "stop") {
			state.stopped = true;
			return;
		}
		if (enterResult !== "skip") switch (node.kind) {
			case NodeKind.Text:
				visitor.visitText?.(node, ctx);
				break;
			case NodeKind.Variable:
				visitor.visitVariable?.(node, ctx);
				break;
			case NodeKind.Tag:
				visitor.visitTag?.(node, ctx);
				for (let j = 0; j < node.args.length; j++) {
					if (state.stopped) return;
					const arg = node.args[j];
					if (!arg) continue;
					const argCtx = {
						parent: node,
						depth: depth + 1,
						index: j
					};
					const argEnter = visitor.enter?.(arg, argCtx);
					if (argEnter === "stop") {
						state.stopped = true;
						return;
					}
					if (argEnter !== "skip") {
						visitor.visitArgument?.(arg, argCtx);
						walkInner(arg.nodes, visitor, arg, depth + 2, state);
					}
					visitor.leave?.(arg, argCtx);
				}
		}
		visitor.leave?.(node, ctx);
	}
}
function findNodes(nodes, predicate) {
	const found = [];
	walk(nodes, { enter(node) {
		if ("kind" in node && node.kind !== NodeKind.Argument) {
			if (predicate(node)) found.push(node);
		}
	} });
	return found;
}
function collectVariableNames(nodes) {
	const names = /* @__PURE__ */ new Set();
	walk(nodes, { visitVariable(n) {
		names.add(n.name);
	} });
	return names;
}
function collectTagNames(nodes) {
	const names = /* @__PURE__ */ new Set();
	walk(nodes, { visitTag(n) {
		names.add(n.name);
	} });
	return names;
}
// src/lib/compiler/Template.ts
var Template = class Template {
	compiled;
	diagnostics;
	constructor(compiled, diagnostics) {
		this.compiled = compiled;
		this.diagnostics = diagnostics;
	}
	static compile(source, options) {
		const result = parse(source, options);
		return new Template(result.template, result.diagnostics);
	}
	render(options) {
		return render(this.compiled, options);
	}
	async renderAsync(options) {
		return renderAsync(this.compiled, options);
	}
	get variableNames() {
		return collectVariableNames(this.compiled.nodes);
	}
	get tagNames() {
		return collectTagNames(this.compiled.nodes);
	}
	get nodes() {
		return this.compiled.nodes;
	}
	get source() {
		return this.compiled.source;
	}
	get hasErrors() {
		return this.diagnostics.some((d) => d.severity === "error");
	}
	get hasWarnings() {
		return this.diagnostics.some((d) => d.severity === "warning");
	}
};
// src/lib/resolvers/pathResolver.ts
const FORBIDDEN_KEYS = /* @__PURE__ */ new Set([
	"__proto__",
	"prototype",
	"constructor"
]);
function pathResolver(data) {
	return (name, _ctx) => {
		return walkPath(data, name);
	};
}
function walkPath(root, path) {
	if (path.length === 0) return void 0;
	const segments = path.split(".");
	let current = root;
	for (const segment of segments) {
		if (FORBIDDEN_KEYS.has(segment)) return void 0;
		if (typeof current === "function" && current.length === 0) try {
			current = current();
		} catch {
			return;
		}
		if (current === null || current === void 0) return void 0;
		if (Array.isArray(current)) {
			const idx = Number(segment);
			if (!Number.isInteger(idx) || idx < 0 || idx >= current.length) return void 0;
			current = current[idx];
			continue;
		}
		if (typeof current !== "object") return;
		if (!Object.hasOwn(current, segment)) return void 0;
		current = current[segment];
	}
	if (typeof current === "function" && current.length === 0) try {
		current = current();
	} catch {
		return;
	}
	if (current === null || current === void 0) return void 0;
	const t = typeof current;
	if (t === "string" || t === "number" || t === "boolean") return current;
	if (t === "bigint") return current.toString();
	return current;
}
// src/lib/tags/builtins.ts
function isTruthy(value) {
	if (value.length === 0) return false;
	const lower = value.trim().toLowerCase();
	return lower !== "0" && lower !== "false" && lower !== "null" && lower !== "undefined" && lower !== "no";
}
function maybeAwait(v, then) {
	if (v && typeof v.then === "function") return v.then(then);
	return then(v);
}
function toItems(list) {
	const trimmed = list.trim();
	if (trimmed.length >= 2 && trimmed.charCodeAt(0) === 91 && trimmed.charCodeAt(trimmed.length - 1) === 93) try {
		const parsed = JSON.parse(trimmed);
		if (Array.isArray(parsed)) return parsed.map((v) => stringify(v));
	} catch {}
	return list.length === 0 ? [] : list.split(",").map((s) => s.trim());
}
const ifTag = defineStructuralTag((args, _ctx, render) => {
	if (args.length < 2 || args.length > 3) return "";
	const condExpr = args[0];
	const thenExpr = args[1];
	if (!condExpr || !thenExpr) return "";
	return maybeAwait(render(condExpr), (resolved) => {
		if (isTruthy(resolved)) return render(thenExpr);
		return args[2] ? render(args[2]) : "";
	});
});
const unlessTag = defineStructuralTag((args, _ctx, render) => {
	if (args.length < 2 || args.length > 3) return "";
	const condExpr = args[0];
	const thenExpr = args[1];
	if (!condExpr || !thenExpr) return "";
	return maybeAwait(render(condExpr), (resolved) => {
		if (!isTruthy(resolved)) return render(thenExpr);
		return args[2] ? render(args[2]) : "";
	});
});
const eachTag = defineStructuralTag((args, _ctx, render) => {
	if (args.length < 2 || args.length > 3) return "";
	const listExpr = args[0];
	const itemExpr = args[1];
	if (!listExpr || !itemExpr) return "";
	return maybeAwait(render(listExpr), (list) => {
		const items = toItems(list);
		if (items.length === 0) return "";
		return maybeAwait(args[2] ? render(args[2]) : "", (sep) => {
			const out = [];
			for (let i = 0; i < items.length; i++) {
				const item = items[i];
				if (item === void 0) continue;
				out.push(render(itemExpr, {
					it: item,
					idx: i,
					idx1: i + 1,
					first: i === 0,
					last: i === items.length - 1
				}));
			}
			if (out.some((p) => p && typeof p.then === "function")) return Promise.all(out).then((parts) => parts.join(sep));
			return out.join(sep);
		});
	});
});
const eqTag = (args) => {
	if (args.length !== 2) return "";
	return args[0] === args[1] ? "true" : "";
};
const neTag = (args) => {
	if (args.length !== 2) return "";
	return args[0] !== args[1] ? "true" : "";
};
const gtTag = (args) => {
	if (args.length !== 2) return "";
	const a = Number(args[0]);
	const b = Number(args[1]);
	if (!Number.isFinite(a) || !Number.isFinite(b)) return "";
	return a > b ? "true" : "";
};
const ltTag = (args) => {
	if (args.length !== 2) return "";
	const a = Number(args[0]);
	const b = Number(args[1]);
	if (!Number.isFinite(a) || !Number.isFinite(b)) return "";
	return a < b ? "true" : "";
};
const gteTag = (args) => {
	if (args.length !== 2) return "";
	const a = Number(args[0]);
	const b = Number(args[1]);
	if (!Number.isFinite(a) || !Number.isFinite(b)) return "";
	return a >= b ? "true" : "";
};
const lteTag = (args) => {
	if (args.length !== 2) return "";
	const a = Number(args[0]);
	const b = Number(args[1]);
	if (!Number.isFinite(a) || !Number.isFinite(b)) return "";
	return a <= b ? "true" : "";
};
const notTag = (args) => args.length === 1 && !isTruthy(args[0] ?? "") ? "true" : "";
const upperTag = (args) => (args[0] ?? "").toUpperCase();
const lowerTag = (args) => (args[0] ?? "").toLowerCase();
const trimTag = (args) => (args[0] ?? "").trim();
const lengthTag = (args) => String((args[0] ?? "").length);
const replaceTag = (args) => {
	if (args.length !== 3) return args[0] ?? "";
	return (args[0] ?? "").split(args[1] ?? "").join(args[2] ?? "");
};
const defaultTag = (args) => {
	if (args.length !== 2) return args[0] ?? "";
	const value = args[0] ?? "";
	const fallback = args[1] ?? "";
	return isTruthy(value) ? value : fallback;
};
const builtinTags = {
	if: ifTag,
	unless: unlessTag,
	each: eachTag,
	eq: eqTag,
	ne: neTag,
	gt: gtTag,
	lt: ltTag,
	gte: gteTag,
	lte: lteTag,
	not: notTag,
	upper: upperTag,
	lower: lowerTag,
	trim: trimTag,
	length: lengthTag,
	replace: replaceTag,
	default: defaultTag
};
export { AggregateParseError, Lexer, MaxDepthError, NodeKind as NodeKindValues, RenderError, Stream, StrictModeError, TagParseError, Template, TokenKind as TokenKindValues, builtinTags, collectTagNames, collectVariableNames, defaultTag, defineStructuralTag, eachTag, eqTag, findNodes, gtTag, gteTag, ifTag, isStructural, isTruthy, lengthTag, lowerTag, ltTag, lteTag, neTag, notTag, parse, pathResolver, render, renderAsync, replaceTag, stringify, trimTag, unlessTag, upperTag, walk, withLocals };

