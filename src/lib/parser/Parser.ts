import type {
    ArgumentNode,
    CompiledTemplate,
    ParseDiagnostic,
    ParseResult,
    ParserOptions,
    Span,
    TagNode,
    TemplateNode,
    TextNode,
    Token,
    VariableNode,
} from "../../types.js";
import { NodeKind, TokenKind } from "../../types.js";
import { AggregateParseError, MaxDepthError } from "../errors/Errors.js";
import { Lexer } from "../lexer/Lexer.js";

const DEFAULT_MAX_DEPTH = 32;

// The lexer always emits EOF. Keep just the current token, even for
// deeply nested tags, so consumed tokens can be collected during parsing.
class TokenCursor {
    private readonly iterator: Iterator<Token>;
    public current: Token;

    constructor(lexer: Lexer) {
        this.iterator = lexer[Symbol.iterator]();
        this.current = this.nextToken();
    }

    private nextToken(): Token {
        const token = this.iterator.next();
        if (token.done) throw new Error("Lexer ended without an EOF token");
        return token.value;
    }

    advance(): void {
        this.current = this.nextToken();
    }
}

/**
 * Parse a template into an AST. Pure function — no shared state, safe to call
 * concurrently (or, in a worker, in parallel) on different inputs.
 *
 * Behavior:
 *   - Returns { template, diagnostics }. In strict mode, throws AggregateParseError
 *     if diagnostics contain errors.
 *   - Unclosed tags become text in non-strict mode (with a diagnostic).
 *   - Empty {} becomes empty text in non-strict mode.
 *   - Variable names are NOT trimmed; whitespace inside { ... } is preserved
 *     as part of the name. (This is a deliberate departure from v1's silent trim.)
 */
export function parse(input: string, options: ParserOptions = {}): ParseResult {
    const strict = options.strict ?? false;
    const maxDepth = options.maxDepth ?? DEFAULT_MAX_DEPTH;
    const lexer = new Lexer(input, options);
    const cursor = new TokenCursor(lexer);

    const diagnostics: ParseDiagnostic[] = [];

    const nodes = parseNodes(
        cursor,
        diagnostics,
        0,
        maxDepth,
        /* inTag */ false,
        lexer,
    );

    if (strict) {
        const errors = diagnostics.filter((d) => d.severity === "error");
        if (errors.length > 0) {
            throw new AggregateParseError(errors);
        }
    }

    const template: CompiledTemplate = { nodes, source: input };
    return { template, diagnostics };
}

function parseNodes(
    cursor: TokenCursor,
    diagnostics: ParseDiagnostic[],
    depth: number,
    maxDepth: number,
    inTag: boolean,
    lexer: Lexer,
): TemplateNode[] {
    if (depth > maxDepth) {
        throw new MaxDepthError(maxDepth, cursor.current.span);
    }
    const out: TemplateNode[] = [];

    while (true) {
        const tok = cursor.current;

        if (tok.kind === TokenKind.EOF) break;

        // Inside a tag, these are terminators handled by the caller.
        if (
            inTag &&
            (tok.kind === TokenKind.Pipe || tok.kind === TokenKind.TagEnd)
        ) {
            break;
        }

        if (tok.kind === TokenKind.TagStart) {
            const tagNode = parseTag(
                cursor,
                diagnostics,
                depth,
                maxDepth,
                lexer,
            );
            if (tagNode.kind === NodeKind.Text) {
                pushText(out, tagNode.value, tagNode.span);
            } else {
                out.push(tagNode);
            }
            continue;
        }

        // Plain text and any remaining punctuation are literal here.
        pushText(out, tok.value, tok.span);
        cursor.advance();
    }

    return out;
}

/**
 * Parse a tag starting at the current TagStart token.
 * Returns:
 *   - TagNode for {name:arg|arg}
 *   - VariableNode for {name}
 *   - TextNode if the tag is malformed and we recover by treating the run as text
 */
function parseTag(
    cursor: TokenCursor,
    diagnostics: ParseDiagnostic[],
    depth: number,
    maxDepth: number,
    lexer: Lexer,
): TagNode | VariableNode | TextNode {
    const startTok = cursor.current;
    cursor.advance(); // consume TagStart

    // Collect the "name" portion: text tokens up until the first Colon or TagEnd.
    let name = "";
    let nameEnd: Span | null = null;
    let sawColon = false;
    let sawEnd = false;

    while (true) {
        const t = cursor.current;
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
            // pipe before colon — malformed.
            diagnostics.push({
                severity: "error",
                message: "Unexpected '|' in tag name",
                span: t.span,
                hint: "Did you mean ':' to start arguments?",
            });
            // Recover: treat the whole thing up to TagEnd or EOF as text.
            return recoverTagAsText(startTok, cursor);
        }
        if (t.kind === TokenKind.TagStart) {
            // Nested tags are only valid in arguments.
            diagnostics.push({
                severity: "error",
                message: "Tag started inside a tag name",
                span: t.span,
                hint: "Tag names cannot contain another tag. Close the outer tag first.",
            });
            return recoverTagAsText(startTok, cursor);
        }
        // Text token — accumulate.
        name += t.value;
        nameEnd = t.span;
        cursor.advance();
    }

    if (!sawColon && !sawEnd) {
        // Hit EOF before the tag closed.
        diagnostics.push({
            severity: "error",
            message: "Unclosed tag",
            span: startTok.span,
            hint: `Expected '${lexer.tagEnd}' to close the tag.`,
        });
        // Recover: emit the start delimiter + whatever name we collected as text.
        const lastSpan = nameEnd ?? startTok.span;
        return {
            kind: NodeKind.Text,
            value: lexer.tagStart + name,
            span: { start: startTok.span.start, end: lastSpan.end },
        };
    }

    if (sawEnd) {
        const endTok = cursor.current;
        cursor.advance(); // consume TagEnd

        if (name.length === 0) {
            // Empty {} — degrade to empty text with a warning.
            diagnostics.push({
                severity: "warning",
                message: "Empty tag",
                span: { start: startTok.span.start, end: endTok.span.end },
                hint: "Empty tags are ignored.",
            });
            return {
                kind: NodeKind.Text,
                value: "",
                span: { start: startTok.span.start, end: endTok.span.end },
            };
        }

        return {
            kind: NodeKind.Variable,
            name,
            span: { start: startTok.span.start, end: endTok.span.end },
        };
    }

    // sawColon: parse arguments.
    const colonTok = cursor.current;
    cursor.advance(); // consume colon

    if (name.length === 0) {
        diagnostics.push({
            severity: "error",
            message: "Tag must have a name before ':'",
            span: colonTok.span,
        });
        return recoverTagAsText(startTok, cursor);
    }

    const args: ArgumentNode[] = [];

    // Parse one argument at a time, each terminated by Pipe or TagEnd.
    while (true) {
        const argStart = cursor.current.span;
        const argNodes = parseNodes(
            cursor,
            diagnostics,
            depth + 1,
            maxDepth,
            /* inTag */ true,
            lexer,
        );

        const next = cursor.current;
        if (next.kind === TokenKind.EOF) {
            diagnostics.push({
                severity: "error",
                message: "Unclosed tag",
                span: startTok.span,
                hint: `Expected '${lexer.tagEnd}' to close '${name}'.`,
            });
            // Recover: synthesize argument with what we have.
            const argEnd =
                argNodes.length > 0
                    ? (argNodes[argNodes.length - 1]?.span.end ?? argStart.end)
                    : argStart.end;
            args.push({
                kind: NodeKind.Argument,
                nodes: argNodes,
                span: { start: argStart.start, end: argEnd },
            });
            return {
                kind: NodeKind.Tag,
                name,
                args,
                span: { start: startTok.span.start, end: argEnd },
            };
        }

        const argEnd = next.span.start;
        args.push({
            kind: NodeKind.Argument,
            nodes: argNodes,
            span: { start: argStart.start, end: argEnd },
        });

        if (next.kind === TokenKind.TagEnd) {
            cursor.advance(); // consume TagEnd
            return {
                kind: NodeKind.Tag,
                name,
                args,
                span: { start: startTok.span.start, end: next.span.end },
            };
        }
        // The only other terminator inside an argument is a pipe.
        cursor.advance();
    }
}

function recoverTagAsText(startTok: Token, cursor: TokenCursor): TextNode {
    // Walk forward until TagEnd or EOF, collecting raw text. We're in error recovery —
    // do the simplest thing: rebuild source from token values.
    let text = startTok.value;
    let endSpan: Span = startTok.span;
    while (true) {
        const t = cursor.current;
        if (t.kind === TokenKind.EOF) break;
        text += t.value;
        endSpan = t.span;
        cursor.advance();
        if (t.kind === TokenKind.TagEnd) break;
    }
    return {
        kind: NodeKind.Text,
        value: text,
        span: { start: startTok.span.start, end: endSpan.end },
    };
}

function pushText(out: TemplateNode[], value: string, span: Span): void {
    if (value.length === 0) return;
    const last = out[out.length - 1];
    if (last && last.kind === NodeKind.Text) {
        // Merge adjacent text nodes for cleaner ASTs.
        const merged: TextNode = {
            kind: NodeKind.Text,
            value: last.value + value,
            span: { start: last.span.start, end: span.end },
        };
        out[out.length - 1] = merged;
        return;
    }
    out.push({ kind: NodeKind.Text, value, span });
}
