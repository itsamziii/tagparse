import type {
    ArgumentNode,
    CompiledTemplate,
    RenderContext,
    TagHandler,
    TagNode,
    TemplateNode,
    VariableResolver,
} from "../../types.js";
import { NodeKind } from "../../types.js";
import { RenderError } from "../errors/Errors.js";
import { builtinTags, renderBuiltin } from "../tags/builtins.js";
import {
    type AnyTagHandler,
    isStructural,
    type StructuralTagHandler,
    stringify,
} from "./Handlers.js";
import {
    type Budget,
    budgetContext,
    budgetOf,
    checkLength,
    createBudget,
    locateLimitError,
    type RenderSafety,
    safeValue,
} from "./Limits.js";
import type { Plan, TaggedPlan } from "./Plan.js";

export {
    type AnyTagHandler,
    defineStructuralTag,
    isStructural,
    type StructuralTagHandler,
    stringify,
} from "./Handlers.js";

export const MAX_RENDER_DEPTH = 64;

export interface RenderOptions<Ctx = unknown> extends RenderSafety {
    readonly data?: Ctx;
    readonly variables?: VariableResolver<Ctx> | Record<string, unknown>;
    readonly tags?: Readonly<Record<string, AnyTagHandler<Ctx>>>;
    /**
     * Make the built-in tags, such as `{if}`, `{each}` and `{upper}`,
     * available without passing them. A tag in `tags` with the same name
     * wins. Default: `true`. Pass `false` to allow only the tags in `tags`,
     * for example to limit what server admins' templates can do.
     */
    readonly builtins?: boolean;
    /**
     * Called when a variable is referenced but not found. Defaults to "" (empty).
     * Return undefined to use default; return a string to substitute.
     */
    readonly onMissingVariable?: (
        name: string,
        ctx: RenderContext<Ctx>,
    ) => string | undefined;
    /**
     * Called when a tag is referenced but no handler is registered. Defaults to "".
     */
    readonly onMissingTag?: (
        name: string,
        args: readonly string[],
        ctx: RenderContext<Ctx>,
    ) => string | undefined;
}

/**
 * Render a parsed template against data. Synchronous.
 */
export function render<Ctx = unknown>(
    template: CompiledTemplate,
    options: RenderOptions<Ctx> = {},
): string {
    return renderTemplate(template, options);
}

export function renderTemplate<Ctx>(
    template: CompiledTemplate,
    options: RenderOptions<Ctx> = {},
    plan?: Plan,
): string {
    const budget = createBudget(options);
    const variables = options.variables;
    const simple =
        typeof variables !== "function" && !options.onMissingVariable;
    if (simple && variables) {
        if (plan?.kind === "text") {
            let out = plan.lead;
            for (const field of plan.fields) {
                const v = recordValue(variables, field.key);
                out += safeValue(
                    budget,
                    typeof v === "string" ? v : stringify(v),
                );
                out += field.after;
            }
            checkLength(budget, out.length);
            return out;
        }
        if (plan) return renderPlannedTag(plan, variables, options, budget);
    }
    // Plain interpolation needs no handler context, locals map or resolver
    // closure. Check the shape before evaluating any lazy values.
    if (simple && template.nodes.every((node) => node.kind !== NodeKind.Tag)) {
        let text = "";
        for (const node of template.nodes) {
            if (node.kind === NodeKind.Text) text += node.value;
            else if (node.kind === NodeKind.Variable && variables)
                text += safeValue(
                    budget,
                    stringify(recordValue(variables, node.name)),
                );
            checkLength(budget, text.length);
        }
        return text;
    }
    const data = (options.data ?? ({} as Ctx)) as Ctx;
    const resolver = normalizeResolver(variables);
    const tags = options.tags ?? {};

    const ctx = budgetContext(data, 0, budget);

    return renderNodes(template.nodes, ctx, resolver, tags, options);
}

// Preserve lookup order even when a prefix getter changes the tag registry.
// A custom handler resumes at the tag, without replaying earlier variables.
function renderPlannedTag<Ctx>(
    plan: TaggedPlan,
    variables: Record<string, unknown>,
    options: RenderOptions<Ctx>,
    budget: Budget,
): string {
    const data = options.data ?? ({} as Ctx);
    const tags = options.tags ?? {};
    let prefix = plan.before;
    if (plan.name !== undefined) {
        const v = recordValue(variables, plan.name);
        if (v != null)
            prefix += safeValue(
                budget,
                typeof v === "string" ? v : stringify(v),
            );
        else
            prefix +=
                options.onMissingVariable?.(
                    plan.name,
                    budgetContext(data, 0, budget),
                ) ?? "";
    }
    prefix += plan.middle;
    checkLength(budget, prefix.length);
    const node = plan.tag;
    const handler = findTag(tags, node.name, options.builtins);
    let out: string;
    if (handler && structural(node, handler)) {
        try {
            const handle = handler.handle;
            if (handle === plan.handle) {
                const value =
                    recordValue(variables, plan.variable) ??
                    options.onMissingVariable?.(
                        plan.variable,
                        budgetContext(data, 1, budget),
                    );
                out = prefix + plan.apply(value, budget) + plan.after;
            } else {
                out =
                    prefix +
                    renderStructural(
                        node,
                        handler,
                        handle,
                        budgetContext(data, 0, budget),
                        normalizeResolver(variables),
                        tags,
                        options,
                    ) +
                    plan.after;
            }
            checkLength(budget, out.length);
        } catch (err) {
            throw tagError(node, err);
        }
        return out;
    }
    out =
        prefix +
        renderOrdinary(
            node,
            handler,
            budgetContext(data, 0, budget),
            normalizeResolver(variables),
            tags,
            options,
        ) +
        plan.after;
    checkLength(budget, out.length);
    return out;
}

const builtins: Readonly<Record<string, AnyTagHandler>> = builtinTags;

/**
 * Look a tag up in the caller's registry, then among the built-ins unless
 * they are turned off. Reads the registry once per lookup, so a registry
 * that changes during a render is seen as it is at that moment. A name the
 * caller sets to `undefined` stays missing.
 */
export function findTag<H>(
    tags: Readonly<Record<string, H>>,
    name: string,
    useBuiltins: boolean | undefined,
): H | undefined {
    const handler = tags[name];
    if (handler !== undefined || useBuiltins === false || name in tags)
        return handler;
    if (!Object.hasOwn(builtins, name)) return undefined;
    // Built-in handlers never read the context, so they fit any Ctx.
    return builtins[name] as unknown as H;
}

// The marker itself can be an accessor. Wrap its error just like a handler error.
function structural<Ctx>(
    node: TagNode,
    handler: AnyTagHandler<Ctx>,
): handler is StructuralTagHandler<Ctx> {
    try {
        return isStructural(handler);
    } catch (err) {
        throw tagError(node, err);
    }
}

function renderNodes<Ctx>(
    nodes: readonly TemplateNode[],
    ctx: RenderContext<Ctx>,
    resolver: VariableResolver<Ctx> | undefined,
    tags: Readonly<Record<string, AnyTagHandler<Ctx>>>,
    options: RenderOptions<Ctx>,
): string {
    if (ctx.depth > MAX_RENDER_DEPTH) {
        throw new RenderError(`Render depth exceeded ${MAX_RENDER_DEPTH}`);
    }

    const budget = budgetOf(ctx);
    let out = "";
    for (const node of nodes) {
        out += renderNode(node, ctx, resolver, tags, options);
        checkLength(budget, out.length);
    }
    return out;
}

function renderNode<Ctx>(
    node: TemplateNode,
    ctx: RenderContext<Ctx>,
    resolver: VariableResolver<Ctx> | undefined,
    tags: Readonly<Record<string, AnyTagHandler<Ctx>>>,
    options: RenderOptions<Ctx>,
): string {
    switch (node.kind) {
        case NodeKind.Text:
            return node.value;
        case NodeKind.Variable: {
            const fromLocals = ctx.locals.get(node.name);
            if (fromLocals !== undefined)
                return safeValue(budgetOf(ctx), stringify(fromLocals));
            if (resolver) {
                const v = resolver(node.name, ctx);
                if (v !== undefined && v !== null)
                    return safeValue(budgetOf(ctx), stringify(v));
            }
            const fallback = options.onMissingVariable?.(node.name, ctx);
            return fallback ?? "";
        }
        case NodeKind.Tag: {
            const handler = findTag(tags, node.name, options.builtins);
            if (!handler || !structural(node, handler))
                return renderOrdinary(
                    node,
                    handler,
                    ctx,
                    resolver,
                    tags,
                    options,
                );
            try {
                return renderStructural(
                    node,
                    handler,
                    handler.handle,
                    ctx,
                    resolver,
                    tags,
                    options,
                );
            } catch (err) {
                throw tagError(node, err);
            }
        }
    }
}

function renderStructural<Ctx>(
    node: TagNode,
    handler: StructuralTagHandler<Ctx>,
    handle: StructuralTagHandler<Ctx>["handle"],
    ctx: RenderContext<Ctx>,
    resolver: VariableResolver<Ctx> | undefined,
    tags: Readonly<Record<string, AnyTagHandler<Ctx>>>,
    options: RenderOptions<Ctx>,
): string {
    const args = node.args;
    const renderArgFn = (
        arg: ArgumentNode,
        locals?: Record<string, unknown>,
    ): string => {
        if (!locals) return renderArg(arg, ctx, resolver, tags, options);
        return renderNodes(
            arg.nodes,
            withLocals(ctx, locals),
            resolver,
            tags,
            options,
        );
    };
    if (ctx.depth < MAX_RENDER_DEPTH) {
        const value = renderBuiltin(handle, args, renderArgFn, budgetOf(ctx));
        if (value !== undefined) return value;
    }
    const result = Reflect.apply(handle, handler, [args, ctx, renderArgFn]);
    return tagResult(node, result, ctx);
}

function renderOrdinary<Ctx>(
    node: TagNode,
    handler: TagHandler<Ctx> | undefined,
    ctx: RenderContext<Ctx>,
    resolver: VariableResolver<Ctx> | undefined,
    tags: Readonly<Record<string, AnyTagHandler<Ctx>>>,
    options: RenderOptions<Ctx>,
): string {
    if (!handler) {
        const evaledArgs = node.args.map((a) =>
            renderArg(a, ctx, resolver, tags, options),
        );
        const fallback = options.onMissingTag?.(node.name, evaledArgs, ctx);
        return fallback ?? "";
    }

    try {
        const eagerArgs = node.args.map((a) =>
            renderArg(a, ctx, resolver, tags, options),
        );
        const result = handler(eagerArgs, ctx);
        return tagResult(node, result, ctx);
    } catch (err) {
        throw tagError(node, err);
    }
}

function tagResult(
    node: TagNode,
    result: unknown,
    ctx: RenderContext<unknown>,
) {
    if (
        result &&
        typeof (result as unknown as Promise<unknown>).then === "function"
    ) {
        throw new RenderError(
            `Tag '${node.name}' returned a Promise; use renderAsync() for async tags.`,
            { tagName: node.name, span: node.span },
        );
    }
    const text = stringify(result);
    checkLength(budgetOf(ctx), text.length);
    return text;
}

function tagError(node: TagNode, err: unknown) {
    if (err instanceof RenderError)
        return locateLimitError(err, node.name, node.span);
    return new RenderError(
        `Tag '${node.name}' threw during render: ${(err as Error).message}`,
        {
            tagName: node.name,
            span: node.span,
            cause: err,
        },
    );
}

function renderArg<Ctx>(
    arg: ArgumentNode,
    ctx: RenderContext<Ctx>,
    resolver: VariableResolver<Ctx> | undefined,
    tags: Readonly<Record<string, AnyTagHandler<Ctx>>>,
    options: RenderOptions<Ctx>,
): string {
    if (
        ctx.depth < MAX_RENDER_DEPTH &&
        arg.nodes.length === 1 &&
        arg.nodes[0]?.kind === NodeKind.Text
    )
        return arg.nodes[0].value;
    return renderNodes(
        arg.nodes,
        { ...ctx, depth: ctx.depth + 1 },
        resolver,
        tags,
        options,
    );
}

/**
 * Normalize a record-shaped `variables` option into a function resolver.
 *
 * Behaviour:
 *   - Only own properties are considered (no prototype walks).
 *   - Zero-arg functions are auto-invoked, so `{ user: () => fetchUser() }` works.
 *     If the function throws, the lookup falls through to onMissingVariable.
 *   - Functions that take arguments are returned as undefined to avoid
 *     accidentally invoking object methods like toString or hasOwnProperty.
 */
export function normalizeResolver<Ctx>(
    v: VariableResolver<Ctx> | Record<string, unknown> | undefined,
): VariableResolver<Ctx> | undefined {
    if (!v) return undefined;
    if (typeof v === "function") return v;
    return (name: string) => recordValue(v, name);
}

function recordValue(
    v: Record<string, unknown>,
    name: string,
): ReturnType<VariableResolver> {
    if (!Object.hasOwn(v, name)) return undefined;
    const value = v[name];
    if (typeof value !== "function")
        return value as ReturnType<VariableResolver>;
    if (value.length !== 0) return undefined;
    try {
        return value() as ReturnType<VariableResolver>;
    } catch {
        return undefined;
    }
}

/**
 * Produce a new context with additional locals merged on top of the existing
 * ones. Bumps depth by 1. Used by both the sync and async renderers and by
 * structural tag handlers.
 */
export function withLocals<Ctx>(
    ctx: RenderContext<Ctx>,
    locals: Record<string, unknown>,
): RenderContext<Ctx> {
    // Preserve a separate scope per iteration, including async renders, without
    // allocating an array of key/value pairs for every item.
    const merged = ctx.locals.size
        ? new Map(ctx.locals)
        : new Map<string, unknown>();
    for (const key of Object.keys(locals)) merged.set(key, locals[key]);
    return { ...ctx, locals: merged, depth: ctx.depth + 1 };
}
