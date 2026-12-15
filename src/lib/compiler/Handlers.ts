import type {
    ArgumentNode,
    Awaitable,
    RenderContext,
    TagHandler,
} from "../../types.js";

/**
 * Structural tag handler — receives the raw argument AST nodes plus a
 * `render` callback to evaluate any subset on demand. Use for {if}, {each},
 * {switch} and other tags where some args should not always be rendered.
 *
 * Return value may be a promise, in which case the async renderer awaits it.
 * The sync renderer rejects promise returns with a clear error.
 */
export interface StructuralTagHandler<Ctx = unknown> {
    readonly structural: true;
    handle(
        args: readonly ArgumentNode[],
        ctx: RenderContext<Ctx>,
        render: (
            arg: ArgumentNode,
            withLocals?: Record<string, unknown>,
        ) => Awaitable<string>,
    ): Awaitable<string | number | boolean | null | undefined>;
}

export type AnyTagHandler<Ctx = unknown> =
    | TagHandler<Ctx>
    | StructuralTagHandler<Ctx>;

export function isStructural<Ctx>(
    h: AnyTagHandler<Ctx>,
): h is StructuralTagHandler<Ctx> {
    return (
        typeof h === "object" &&
        h !== null &&
        (h as StructuralTagHandler<Ctx>).structural === true
    );
}

export function defineStructuralTag<Ctx = unknown>(
    handle: StructuralTagHandler<Ctx>["handle"],
): StructuralTagHandler<Ctx> {
    return { structural: true, handle };
}

/**
 * Convert a tag/variable result into a string for splicing into output.
 *
 * Rules:
 *   - null/undefined → ""
 *   - string → as-is
 *   - number/boolean/bigint → String(v)
 *   - Date → ISO string
 *   - plain object/array → JSON.stringify, with a circular-safe fallback to ""
 *   - everything else (functions, symbols) → ""
 *
 * The previous behaviour of String(v) for objects produced "[object Object]",
 * which is almost never what users want in a rendered chat message.
 */
export function stringify(v: unknown): string {
    if (v === null || v === undefined) return "";
    const t = typeof v;
    if (t === "string") return v as string;
    if (t === "number" || t === "boolean") return String(v);
    if (t === "bigint") return (v as bigint).toString();
    if (t === "function" || t === "symbol") return "";
    if (t !== "object") return "";

    if (v instanceof Date) return v.toISOString();

    try {
        const out = JSON.stringify(v);
        return out ?? "";
    } catch {
        // Circular references or non-serializable contents.
        return "";
    }
}
