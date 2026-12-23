import type {
    ArgumentNode,
    AsyncTagHandler,
    AsyncVariableResolver,
    CompiledTemplate,
    RenderContext,
    TagHandler,
    TagNode,
    TemplateNode,
    VariableResolver,
} from "../../types.js";
import { type Awaitable, NodeKind } from "../../types.js";
import { RenderError } from "../errors/Errors.js";
import {
    assertWithinBudget,
    budgetContext,
    budgetOf,
    checkLength,
    createBudget,
    locateLimitError,
    type RenderSafety,
    safeValue,
} from "./Limits.js";
import {
    type AnyTagHandler,
    findTag,
    isStructural,
    MAX_RENDER_DEPTH,
    normalizeResolver,
    type StructuralTagHandler,
    stringify,
    withLocals,
} from "./Render.js";

export interface AsyncStructuralTagHandler<Ctx = unknown> {
    readonly structural: true;
    handle(
        args: readonly ArgumentNode[],
        ctx: RenderContext<Ctx>,
        render: (
            arg: ArgumentNode,
            withLocals?: Record<string, unknown>,
        ) => Promise<string>,
    ): Awaitable<string | number | boolean | null | undefined>;
}

export type AnyAsyncTagHandler<Ctx = unknown> =
    | AsyncTagHandler<Ctx>
    | AsyncStructuralTagHandler<Ctx>
    | StructuralTagHandler<Ctx>
    | TagHandler<Ctx>;

export interface RenderAsyncOptions<Ctx = unknown> extends RenderSafety {
    readonly data?: Ctx;
    readonly variables?:
        | AsyncVariableResolver<Ctx>
        | VariableResolver<Ctx>
        | Record<string, unknown>;
    readonly tags?: Readonly<
        Record<string, AnyAsyncTagHandler<Ctx> | AnyTagHandler<Ctx>>
    >;
    /**
     * Make the built-in tags, such as `{if}`, `{each}` and `{upper}`,
     * available without passing them. A tag in `tags` with the same name
     * wins. Default: `true`. Pass `false` to allow only the tags in `tags`,
     * for example to limit what server admins' templates can do.
     */
    readonly builtins?: boolean;
    readonly onMissingVariable?: (
        name: string,
        ctx: RenderContext<Ctx>,
    ) => string | undefined;
    readonly onMissingTag?: (
        name: string,
        args: readonly string[],
        ctx: RenderContext<Ctx>,
    ) => string | undefined;
}

export async function renderAsync<Ctx = unknown>(
    template: CompiledTemplate,
    options: RenderAsyncOptions<Ctx> = {},
): Promise<string> {
    const data = (options.data ?? ({} as Ctx)) as Ctx;
    const resolver = normalizeResolver(
        options.variables as
            | VariableResolver<Ctx>
            | Record<string, unknown>
            | undefined,
    ) as AsyncVariableResolver<Ctx> | undefined;
    const tags = options.tags ?? {};
    const ctx = budgetContext(data, 0, createBudget(options));
    return renderNodesAsync(template.nodes, ctx, resolver, tags, options);
}

async function renderNodesAsync<Ctx>(
    nodes: readonly TemplateNode[],
    ctx: RenderContext<Ctx>,
    resolver: AsyncVariableResolver<Ctx> | undefined,
    tags: Readonly<
        Record<string, AnyAsyncTagHandler<Ctx> | AnyTagHandler<Ctx>>
    >,
    options: RenderAsyncOptions<Ctx>,
): Promise<string> {
    if (ctx.depth > MAX_RENDER_DEPTH) {
        throw new RenderError(`Render depth exceeded ${MAX_RENDER_DEPTH}`);
    }
    // Sequential by design: tags may share state (e.g. assignment patterns) and
    // ordering matters for side effects. Users who want parallelism should
    // structure their work above the renderer.
    const budget = budgetOf(ctx);
    const parts: string[] = [];
    let length = 0;
    for (const node of nodes) {
        assertWithinBudget(budget);
        const part = await renderNodeAsync(node, ctx, resolver, tags, options);
        length += part.length;
        checkLength(budget, length);
        parts.push(part);
    }
    return parts.join("");
}

async function renderNodeAsync<Ctx>(
    node: TemplateNode,
    ctx: RenderContext<Ctx>,
    resolver: AsyncVariableResolver<Ctx> | undefined,
    tags: Readonly<
        Record<string, AnyAsyncTagHandler<Ctx> | AnyTagHandler<Ctx>>
    >,
    options: RenderAsyncOptions<Ctx>,
): Promise<string> {
    switch (node.kind) {
        case NodeKind.Text:
            return node.value;
        case NodeKind.Variable: {
            const fromLocals = ctx.locals.get(node.name);
            if (fromLocals !== undefined)
                return safeValue(budgetOf(ctx), stringify(fromLocals));
            if (resolver) {
                const v = await resolver(node.name, ctx);
                if (v !== undefined && v !== null)
                    return safeValue(budgetOf(ctx), stringify(v));
            }
            return options.onMissingVariable?.(node.name, ctx) ?? "";
        }
        case NodeKind.Tag:
            return renderTagAsync(node, ctx, resolver, tags, options);
    }
}

async function renderTagAsync<Ctx>(
    node: TagNode,
    ctx: RenderContext<Ctx>,
    resolver: AsyncVariableResolver<Ctx> | undefined,
    tags: Readonly<
        Record<string, AnyAsyncTagHandler<Ctx> | AnyTagHandler<Ctx>>
    >,
    options: RenderAsyncOptions<Ctx>,
): Promise<string> {
    const handler = findTag(tags, node.name, options.builtins);
    if (!handler) {
        const evaledArgs: string[] = [];
        for (const a of node.args)
            evaledArgs.push(
                await renderArgAsync(a, ctx, resolver, tags, options),
            );
        return options.onMissingTag?.(node.name, evaledArgs, ctx) ?? "";
    }

    try {
        if (isStructural(handler as AnyTagHandler<Ctx>)) {
            const renderArgFn = async (
                arg: ArgumentNode,
                locals?: Record<string, unknown>,
            ): Promise<string> => {
                const childCtx = locals
                    ? withLocals(ctx, locals)
                    : { ...ctx, depth: ctx.depth + 1 };
                return renderNodesAsync(
                    arg.nodes,
                    childCtx,
                    resolver,
                    tags,
                    options,
                );
            };
            const result = await (handler as StructuralTagHandler<Ctx>).handle(
                node.args,
                ctx,
                renderArgFn,
            );
            return tagText(result, ctx);
        }

        const eagerArgs: string[] = [];
        for (const a of node.args)
            eagerArgs.push(
                await renderArgAsync(a, ctx, resolver, tags, options),
            );
        const result = await (handler as AsyncTagHandler<Ctx>)(eagerArgs, ctx);
        return tagText(result, ctx);
    } catch (err) {
        if (err instanceof RenderError)
            throw locateLimitError(err, node.name, node.span);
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

function tagText<Ctx>(result: unknown, ctx: RenderContext<Ctx>): string {
    const text = stringify(result);
    checkLength(budgetOf(ctx), text.length);
    return text;
}

async function renderArgAsync<Ctx>(
    arg: ArgumentNode,
    ctx: RenderContext<Ctx>,
    resolver: AsyncVariableResolver<Ctx> | undefined,
    tags: Readonly<
        Record<string, AnyAsyncTagHandler<Ctx> | AnyTagHandler<Ctx>>
    >,
    options: RenderAsyncOptions<Ctx>,
): Promise<string> {
    return renderNodesAsync(
        arg.nodes,
        { ...ctx, depth: ctx.depth + 1 },
        resolver,
        tags,
        options,
    );
}
