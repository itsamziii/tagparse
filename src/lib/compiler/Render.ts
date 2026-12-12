import type {
    ArgumentNode,
    CompiledTemplate,
    RenderContext,
    TagNode,
    TemplateNode,
    VariableResolver,
} from "../../types.js";
import { NodeKind } from "../../types.js";
import { RenderError } from "../errors/Errors.js";
import { renderBuiltin } from "../tags/builtins.js";
import { type AnyTagHandler, isStructural, stringify } from "./Handlers.js";

export {
    type AnyTagHandler,
    defineStructuralTag,
    isStructural,
    type StructuralTagHandler,
    stringify,
} from "./Handlers.js";

export const MAX_RENDER_DEPTH = 64;

export interface RenderOptions<Ctx = unknown> {
    readonly data?: Ctx;
    readonly variables?: VariableResolver<Ctx> | Record<string, unknown>;
    readonly tags?: Readonly<Record<string, AnyTagHandler<Ctx>>>;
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
    const variables = options.variables;
    // Plain interpolation needs no handler context, locals map or resolver
    // closure. Check the shape before evaluating any lazy values.
    if (
        typeof variables !== "function" &&
        !options.onMissingVariable &&
        template.nodes.every((node) => node.kind !== NodeKind.Tag)
    ) {
        let text = "";
        for (const node of template.nodes) {
            if (node.kind === NodeKind.Text) text += node.value;
            else if (node.kind === NodeKind.Variable && variables)
                text += stringify(recordValue(variables, node.name));
        }
        return text;
    }
    const data = (options.data ?? ({} as Ctx)) as Ctx;
    const resolver = normalizeResolver(variables);
    const tags = options.tags ?? {};

    const ctx: RenderContext<Ctx> = {
        data,
        locals: new Map(),
        depth: 0,
    };

    return renderNodes(template.nodes, ctx, resolver, tags, options);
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

    let out = "";
    for (const node of nodes) {
        out += renderNode(node, ctx, resolver, tags, options);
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
            if (fromLocals !== undefined) return stringify(fromLocals);
            if (resolver) {
                const v = resolver(node.name, ctx);
                if (v !== undefined && v !== null) return stringify(v);
            }
            const fallback = options.onMissingVariable?.(node.name, ctx);
            return fallback ?? "";
        }
        case NodeKind.Tag: {
            return renderTag(node, ctx, resolver, tags, options);
        }
    }
}

function renderTag<Ctx>(
    node: TagNode,
    ctx: RenderContext<Ctx>,
    resolver: VariableResolver<Ctx> | undefined,
    tags: Readonly<Record<string, AnyTagHandler<Ctx>>>,
    options: RenderOptions<Ctx>,
): string {
    const handler = tags[node.name];
    if (!handler) {
        const evaledArgs = node.args.map((a) =>
            renderArg(a, ctx, resolver, tags, options),
        );
        const fallback = options.onMissingTag?.(node.name, evaledArgs, ctx);
        return fallback ?? "";
    }

    try {
        if (isStructural(handler)) {
            // Compare the actual implementation, never the tag name. Getters on
            // the registry and handler must run only once, even on fallback.
            const handle = handler.handle;
            const args = node.args;
            const renderArgFn = (
                arg: ArgumentNode,
                locals?: Record<string, unknown>,
            ): string => {
                if (!locals)
                    return renderArg(arg, ctx, resolver, tags, options);
                return renderNodes(
                    arg.nodes,
                    withLocals(ctx, locals),
                    resolver,
                    tags,
                    options,
                );
            };
            if (ctx.depth < MAX_RENDER_DEPTH) {
                const value = renderBuiltin(handle, args, renderArgFn);
                if (value !== undefined) return value;
            }
            const result = Reflect.apply(handle, handler, [
                args,
                ctx,
                renderArgFn,
            ]);
            if (
                result &&
                typeof (result as unknown as Promise<unknown>).then ===
                    "function"
            ) {
                throw new RenderError(
                    `Tag '${node.name}' returned a Promise; use renderAsync() for async tags.`,
                    { tagName: node.name, span: node.span },
                );
            }
            return stringify(result);
        }

        const eagerArgs = node.args.map((a) =>
            renderArg(a, ctx, resolver, tags, options),
        );
        const result = handler(eagerArgs, ctx);
        if (
            result &&
            typeof (result as unknown as Promise<unknown>).then === "function"
        ) {
            throw new RenderError(
                `Tag '${node.name}' returned a Promise; use renderAsync() for async tags.`,
                { tagName: node.name, span: node.span },
            );
        }
        return stringify(result);
    } catch (err) {
        if (err instanceof RenderError) throw err;
        throw new RenderError(
            `Tag '${node.name}' threw during render: ${(err as Error).message}`,
            {
                tagName: node.name,
                span: node.span,
                cause: err,
            },
        );
    }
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
