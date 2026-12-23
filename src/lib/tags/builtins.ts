import {
    type ArgumentNode,
    type Awaitable,
    NodeKind,
    type TagHandler,
} from "../../types.js";
import {
    defineStructuralTag,
    type StructuralTagHandler,
    stringify,
} from "../compiler/Handlers.js";
import {
    type Budget,
    budgetOf,
    checkLength,
    joinedLength,
    safeValue,
    spendIterations,
} from "../compiler/Limits.js";

/**
 * Truthiness rules for tag arguments.
 * Empty string, "0", "false", "null", "undefined", "no" are falsy. Anything else is truthy.
 */
export function isTruthy(value: string): boolean {
    if (value === "true") return true;
    if (value.length === 0 || value === "false") return false;
    const lower = value.trim().toLowerCase();
    return (
        lower !== "0" &&
        lower !== "false" &&
        lower !== "null" &&
        lower !== "undefined" &&
        lower !== "no"
    );
}

/**
 * Helper for built-in tags that need to handle both sync and async render
 * callbacks. The structural API technically returns string, but in the async
 * renderer the callback returns Promise<string>. We detect a thenable at runtime.
 */
function maybeAwait<T>(
    v: Awaitable<T>,
    then: (resolved: T) => Awaitable<string>,
): Awaitable<string> {
    if (v && typeof (v as Promise<T>).then === "function") {
        return (v as Promise<T>).then(then);
    }
    return then(v as T);
}

/**
 * Turn the rendered list argument into items.
 *
 * Array variables reach this tag already JSON-stringified by the renderer
 * (e.g. `["a","b"]`), so a JSON array is parsed back and each element is
 * stringified with the library's normal rules. Anything else is treated as a
 * comma-separated string. Comma items are trimmed; JSON string items are used
 * verbatim.
 */
export function toItems(list: string): string[] {
    const trimmed = list.trim();
    if (
        trimmed.length >= 2 &&
        trimmed.charCodeAt(0) === 0x5b /* [ */ &&
        trimmed.charCodeAt(trimmed.length - 1) === 0x5d /* ] */
    ) {
        try {
            const parsed: unknown = JSON.parse(trimmed);
            if (Array.isArray(parsed)) {
                // JSON.parse created a fresh array, safe to normalize in place.
                for (let i = 0; i < parsed.length; i++) {
                    if (typeof parsed[i] !== "string")
                        parsed[i] = stringify(parsed[i]);
                }
                return parsed;
            }
        } catch {
            // Not a JSON array — fall through to comma split.
        }
    }
    return list.length === 0 ? [] : list.split(",").map((s) => s.trim());
}

/**
 * {if:cond|then|else}
 *   - 2 args: if cond truthy, render then. Else "".
 *   - 3 args: if cond truthy, render then. Else render else.
 */
export const ifTag: StructuralTagHandler = defineStructuralTag(
    (args, _ctx, render) => {
        if (args.length < 2 || args.length > 3) return "";
        const condExpr = args[0];
        const thenExpr = args[1];
        if (!condExpr || !thenExpr) return "";
        const cond = render(condExpr) as Awaitable<string>;
        return maybeAwait(cond, (resolved) => {
            if (isTruthy(resolved))
                return render(thenExpr) as Awaitable<string>;
            return args[2] ? (render(args[2]) as Awaitable<string>) : "";
        }) as string;
    },
);

/**
 * {unless:cond|then|else} — inverse of if.
 */
export const unlessTag: StructuralTagHandler = defineStructuralTag(
    (args, _ctx, render) => {
        if (args.length < 2 || args.length > 3) return "";
        const condExpr = args[0];
        const thenExpr = args[1];
        if (!condExpr || !thenExpr) return "";
        const cond = render(condExpr) as Awaitable<string>;
        return maybeAwait(cond, (resolved) => {
            if (!isTruthy(resolved))
                return render(thenExpr) as Awaitable<string>;
            return args[2] ? (render(args[2]) as Awaitable<string>) : "";
        }) as string;
    },
);

/**
 * {each:list|template|separator?}
 *
 * list: comma-separated string — items cannot contain commas (no escape mechanism).
 * The template re-renders for each item with locals:
 *   {it} = item, {idx} = 0-based index, {idx1} = 1-based, {first}, {last}.
 */
export const eachTag: StructuralTagHandler = defineStructuralTag(
    (args, ctx, render) => {
        if (args.length < 2 || args.length > 3) return "";
        const listExpr = args[0];
        const itemExpr = args[1];
        if (!listExpr || !itemExpr) return "";

        const renderList = render(listExpr) as Awaitable<string>;

        return maybeAwait(renderList, (list) => {
            const items = toItems(list);
            if (items.length === 0) return "";
            const budget = budgetOf(ctx);
            spendIterations(budget, items.length);

            const renderSep = args[2]
                ? (render(args[2]) as Awaitable<string>)
                : "";

            return maybeAwait(renderSep, (sep) => {
                // Keep a running total so many items or a large separator
                // cannot build a string far past the cap before the check.
                let total = sep.length * (items.length - 1);
                const count = (part: string) => {
                    total += part.length;
                    checkLength(budget, total);
                    return part;
                };
                const out: Awaitable<string>[] = [];
                for (let i = 0; i < items.length; i++) {
                    const item = items[i];
                    if (item === undefined) continue;
                    const part = render(itemExpr, {
                        it: item,
                        idx: i,
                        idx1: i + 1,
                        first: i === 0,
                        last: i === items.length - 1,
                    }) as Awaitable<string>;
                    out.push(
                        typeof part === "string"
                            ? count(part)
                            : Promise.resolve(part).then(count),
                    );
                }
                // If any pieces are promises, await all.
                if (
                    out.some(
                        (p) =>
                            p &&
                            typeof (p as Promise<string>).then === "function",
                    )
                ) {
                    return Promise.all(out).then((parts) => parts.join(sep));
                }
                return (out as string[]).join(sep);
            });
        }) as string;
    },
);

// Only literal text around one {it} can be joined without per-item locals.
// Both the compiler and the interpreter must accept the same body shapes.
export function itemWrapper(body: ArgumentNode) {
    const nodes = body.nodes;
    const start = nodes[0];
    const prefix = start?.kind === NodeKind.Text ? start.value : "";
    const index = start?.kind === NodeKind.Text ? 1 : 0;
    const item = nodes[index];
    const suffix = nodes[index + 1];
    if (
        item?.kind !== NodeKind.Variable ||
        item.name !== "it" ||
        (suffix && suffix.kind !== NodeKind.Text) ||
        nodes.length > index + 2
    )
        return;
    return { before: prefix, after: suffix?.value ?? "" };
}

// Capture the original implementations so replacing a built-in's handle
// also replaces its behavior in the synchronous renderer.
const handleEach = eachTag.handle;
const handleIf = ifTag.handle;
const handleUnless = unlessTag.handle;

// Only the synchronous renderer can skip the promise and locals machinery.
// Reject unsupported shapes before evaluating any argument. A getter or
// resolver must never be called again by the fallback handler.
export function renderBuiltin(
    handle: StructuralTagHandler["handle"],
    args: readonly ArgumentNode[],
    render: (arg: ArgumentNode) => string,
    budget?: Budget,
): string | undefined {
    if (handle !== handleEach && handle !== handleIf && handle !== handleUnless)
        return;
    const first = args[0];
    const body = args[1];
    if (!first || !body || args.length > 3) return;
    if (handle !== handleEach) {
        const branch =
            isTruthy(render(first)) === (handle === handleIf) ? body : args[2];
        return branch ? render(branch) : "";
    }
    // A single {it} with optional literal wrappers needs no per-item context.
    const separator = args[2];
    const wrapper = itemWrapper(body);
    if (!wrapper) return;
    const { before: prefix, after: end } = wrapper;
    const items = toItems(render(first));
    if (!items.length) return "";
    spendIterations(budget, items.length);
    // The interpreter escapes each {it} as a value, so the items match it.
    for (let i = 0; i < items.length; i++)
        items[i] = safeValue(budget, items[i] as string);
    const sep = separator ? render(separator) : "";
    checkLength(
        budget,
        joinedLength(items, prefix.length, end.length, sep.length),
    );
    if (items.length === 1) return prefix + items[0] + end;
    return prefix + items.join(end + sep + prefix) + end;
}

/**
 * {eq:a|b} — "true" if equal, "" otherwise (so it composes with {if}).
 */
export const eqTag: TagHandler = (args) => {
    if (args.length !== 2) return "";
    return args[0] === args[1] ? "true" : "";
};

/**
 * {ne:a|b} — inverse of eq.
 */
export const neTag: TagHandler = (args) => {
    if (args.length !== 2) return "";
    return args[0] !== args[1] ? "true" : "";
};

/**
 * {gt:a|b} — numeric comparison. "" if either non-numeric.
 */
export const gtTag: TagHandler = (args) => {
    if (args.length !== 2) return "";
    const a = Number(args[0]);
    const b = Number(args[1]);
    if (!Number.isFinite(a) || !Number.isFinite(b)) return "";
    return a > b ? "true" : "";
};

export const ltTag: TagHandler = (args) => {
    if (args.length !== 2) return "";
    const a = Number(args[0]);
    const b = Number(args[1]);
    if (!Number.isFinite(a) || !Number.isFinite(b)) return "";
    return a < b ? "true" : "";
};

export const gteTag: TagHandler = (args) => {
    if (args.length !== 2) return "";
    const a = Number(args[0]);
    const b = Number(args[1]);
    if (!Number.isFinite(a) || !Number.isFinite(b)) return "";
    return a >= b ? "true" : "";
};

export const lteTag: TagHandler = (args) => {
    if (args.length !== 2) return "";
    const a = Number(args[0]);
    const b = Number(args[1]);
    if (!Number.isFinite(a) || !Number.isFinite(b)) return "";
    return a <= b ? "true" : "";
};

/**
 * {not:value} — flip truthiness; "true" if falsy, "" otherwise.
 */
export const notTag: TagHandler = (args) =>
    args.length === 1 && !isTruthy(args[0] ?? "") ? "true" : "";

/**
 * String tags.
 */
export const upperTag: TagHandler = (args) => (args[0] ?? "").toUpperCase();
export const lowerTag: TagHandler = (args) => (args[0] ?? "").toLowerCase();
export const trimTag: TagHandler = (args) => (args[0] ?? "").trim();
export const lengthTag: TagHandler = (args) => String((args[0] ?? "").length);
export const replaceTag: TagHandler = (args, ctx) => {
    if (args.length !== 3) return args[0] ?? "";
    const parts = (args[0] ?? "").split(args[1] ?? "");
    const replacement = args[2] ?? "";
    // One replace can multiply its input, so check the size before joining.
    checkLength(budgetOf(ctx), joinedLength(parts, 0, 0, replacement.length));
    return parts.join(replacement);
};

/**
 * {default:value|fallback} — return value if truthy, else fallback.
 */
export const defaultTag: TagHandler = (args) => {
    if (args.length !== 2) return args[0] ?? "";
    const value = args[0] ?? "";
    const fallback = args[1] ?? "";
    return isTruthy(value) ? value : fallback;
};

export const builtinTags = {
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
    default: defaultTag,
} as const;
