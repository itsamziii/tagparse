import type {
    CompiledTemplate,
    ParseDiagnostic,
    ParserOptions,
    TemplateNode,
} from "../../types.js";
import { parse } from "../parser/Parser.js";
import { collectTagNames, collectVariableNames } from "../visitor/Visitor.js";
import { makePlan, type Plan } from "./Plan.js";
import { type RenderOptions, renderTemplate } from "./Render.js";
import { type RenderAsyncOptions, renderAsync } from "./RenderAsync.js";

const prepared = Symbol("prepared");
interface Prepared {
    [prepared]?: { compiled: CompiledTemplate; plan: Plan | undefined };
}

/**
 * The friendly facade most users will reach for.
 *
 *   const tpl = Template.compile("Hello {user}!");
 *   tpl.render({ data: { user: "Alice" } });
 *
 * Compile once, render many times. Each render() call is independent and
 * thread-safe (instance has no per-render mutable state).
 */
export class Template {
    public readonly compiled: CompiledTemplate;
    public readonly diagnostics: readonly ParseDiagnostic[];

    private constructor(
        compiled: CompiledTemplate,
        diagnostics: readonly ParseDiagnostic[],
    ) {
        this.compiled = compiled;
        (this as Prepared)[prepared] = {
            compiled,
            plan: makePlan(compiled.nodes),
        };
        this.diagnostics = diagnostics;
    }

    public static compile(source: string, options?: ParserOptions): Template {
        const result = parse(source, options);
        return new Template(result.template, result.diagnostics);
    }

    public render<Ctx = unknown>(options?: RenderOptions<Ctx>): string {
        const compiled = this.compiled;
        const entry = (this as Prepared)[prepared];
        const plan = entry?.compiled === compiled ? entry.plan : undefined;
        return renderTemplate(compiled, options, plan);
    }

    public async renderAsync<Ctx = unknown>(
        options?: RenderAsyncOptions<Ctx>,
    ): Promise<string> {
        return renderAsync(this.compiled, options);
    }

    /** Set of variable names referenced anywhere in the template. */
    public get variableNames(): Set<string> {
        return collectVariableNames(this.compiled.nodes);
    }

    /** Set of tag names used in the template. */
    public get tagNames(): Set<string> {
        return collectTagNames(this.compiled.nodes);
    }

    public get nodes(): readonly TemplateNode[] {
        return this.compiled.nodes;
    }

    public get source(): string {
        return this.compiled.source;
    }

    public get hasErrors(): boolean {
        return this.diagnostics.some((d) => d.severity === "error");
    }

    public get hasWarnings(): boolean {
        return this.diagnostics.some((d) => d.severity === "warning");
    }
}
