import type { RenderContext, Span } from "../../types.js";
import { RenderLimitError } from "../errors/Errors.js";

/** Default cap on the length of any string a render produces. */
export const DEFAULT_MAX_OUTPUT_LENGTH = 100_000;

/** Default cap on the total number of `{each}` items in one render. */
export const DEFAULT_MAX_ITERATIONS = 10_000;

export interface RenderLimits {
    /**
     * Maximum length, in UTF-16 code units, of the rendered output and of
     * every intermediate string, such as a tag argument or a loop body.
     * Default: 100,000. Pass `Infinity` to turn the check off.
     */
    readonly maxOutputLength?: number;
    /**
     * Maximum number of `{each}` items across one render, counting every
     * item of every loop, nested loops included. Default: 10,000. Pass
     * `Infinity` to turn the check off.
     */
    readonly maxIterations?: number;
}

export interface Budget {
    readonly maxOutputLength: number;
    readonly maxIterations: number;
    iterations: number;
    /** Set once a limit is hit, so concurrent async work stops early. */
    exceeded?: RenderLimitError;
}

const budgetKey = Symbol("tagparse.budget");

type Budgeted = { [budgetKey]?: Budget };

function limit(name: keyof RenderLimits, value: unknown, fallback: number) {
    if (value === undefined) return fallback;
    if (typeof value !== "number" || Number.isNaN(value) || value < 0)
        throw new RangeError(
            `${name} must be a non-negative number or Infinity`,
        );
    return value;
}

export function createBudget(options: RenderLimits): Budget {
    return {
        maxOutputLength: limit(
            "maxOutputLength",
            options.maxOutputLength,
            DEFAULT_MAX_OUTPUT_LENGTH,
        ),
        maxIterations: limit(
            "maxIterations",
            options.maxIterations,
            DEFAULT_MAX_ITERATIONS,
        ),
        iterations: 0,
    };
}

/**
 * Make a render context that carries a budget. The budget is stored under a
 * symbol key, so it travels with `{ ...ctx }` copies and `withLocals()`.
 */
export function budgetContext<Ctx>(
    data: Ctx,
    depth: number,
    budget: Budget,
): RenderContext<Ctx> {
    // Build the context in one literal so every render shares its shape.
    const ctx: RenderContext<Ctx> & Budgeted = {
        data,
        locals: new Map(),
        depth,
        [budgetKey]: budget,
    };
    return ctx;
}

export function budgetOf(
    ctx: RenderContext<unknown> | undefined,
): Budget | undefined {
    return (ctx as Budgeted | undefined)?.[budgetKey];
}

function exceed(budget: Budget, error: RenderLimitError): never {
    budget.exceeded ??= error;
    throw error;
}

/** Stop work that is still running after another branch hit a limit. */
export function assertWithinBudget(budget: Budget | undefined) {
    if (budget?.exceeded)
        throw new RenderLimitError(budget.exceeded.limit, budget.exceeded.max);
}

/** Count loop items against the budget before any of them is rendered. */
export function spendIterations(budget: Budget | undefined, count: number) {
    if (!budget) return;
    budget.iterations += count;
    if (budget.iterations > budget.maxIterations)
        exceed(
            budget,
            new RenderLimitError("maxIterations", budget.maxIterations),
        );
}

/** Throw when a string of `length` would go over the output cap. */
export function checkLength(budget: Budget | undefined, length: number) {
    if (budget && length > budget.maxOutputLength)
        exceed(
            budget,
            new RenderLimitError("maxOutputLength", budget.maxOutputLength),
        );
}

/**
 * Point a limit error at the innermost tag that hit it, keeping the first
 * location found as the error travels up through enclosing tags.
 */
export function locateLimitError(
    err: unknown,
    tagName: string,
    span: Span,
): unknown {
    if (!(err instanceof RenderLimitError) || err.span) return err;
    return new RenderLimitError(err.limit, err.max, { tagName, span });
}

/**
 * Length of `items` joined with `before` and `after` around each item and
 * `sep` between them.
 */
export function joinedLength(
    items: readonly string[],
    before: number,
    after: number,
    sep: number,
): number {
    let total = items.length ? (items.length - 1) * sep : 0;
    total += items.length * (before + after);
    for (const item of items) total += item.length;
    return total;
}
