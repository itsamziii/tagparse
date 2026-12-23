import {
    type ArgumentNode,
    NodeKind as K,
    type TagNode,
    type TemplateNode,
} from "../../types.js";
import {
    eachTag,
    ifTag,
    isTruthy,
    itemWrapper,
    toItems,
    unlessTag,
} from "../tags/builtins.js";
import { type StructuralTagHandler, stringify } from "./Handlers.js";
import {
    type Budget,
    checkLength,
    joinedLength,
    safeValue,
    spendIterations,
} from "./Limits.js";

const ifHandle = ifTag.handle;
const unlessHandle = unlessTag.handle;
const eachHandle = eachTag.handle;

// Modern Node can rule out proxy traps without touching the array. Runtimes
// without this API keep the normal serialization path (including browsers).
const runtime = globalThis as typeof globalThis & {
    process?: {
        getBuiltinModule?: (name: string) =>
            | {
                  types?: { isProxy: (obj: unknown) => boolean };
                  constants?: { MAX_STRING_LENGTH: number };
              }
            | undefined;
    };
};
const builtin = runtime.process?.getBuiltinModule;
const isProxy = builtin?.("node:util")?.types?.isProxy;
const maxLength = builtin?.("node:buffer")?.constants?.MAX_STRING_LENGTH ?? 0;

type Action = (v: unknown, budget: Budget) => string;
export type Plan = TaggedPlan | TextPlan;
interface TextPlan {
    kind: "text";
    lead: string;
    fields: { key: string; after: string }[];
}
export interface TaggedPlan {
    kind: "tag";
    tag: TagNode;
    handle: StructuralTagHandler["handle"];
    variable: string;
    apply: Action;
    before: string;
    name: string | undefined;
    middle: string;
    after: string;
}

function literal(arg: ArgumentNode | undefined) {
    if (!arg?.nodes.length) return "";
    if (arg.nodes.length === 1 && arg.nodes[0]?.kind === K.Text)
        return arg.nodes[0].value;
    return undefined;
}

const getterOf = (
    Object.prototype as { __lookupGetter__(key: number): unknown }
).__lookupGetter__;

const escapedWidth = "\\u0000".length;
const jsonMayOverflow = (length: number, items: number) =>
    escapedWidth * (length + items) > maxLength;

function joinWithoutGetters(
    list: unknown[],
    before: string,
    between: string,
    after: string,
    budget: Budget,
): string | undefined {
    const n = list.length;
    if (!n) return "";
    // Items come from the caller's own array. Only the literal wrappers and
    // separators can multiply, so check them up front and the result after.
    checkLength(budget, (n - 1) * between.length + before.length);
    let out = before;
    try {
        for (let i = 0; i < n; i++) {
            if (getterOf.call(list, i) !== undefined) return;
            const item = list[i];
            if (i) out += between;
            if (typeof item === "string") {
                out += safeValue(budget, item);
                continue;
            }
            if (item == null || typeof item === "symbol") continue;
            if (typeof item === "boolean") {
                out += String(item);
                continue;
            }
            if (typeof item !== "number") return;
            if (Number.isFinite(item)) out += String(item);
        }
        out += after;
    } catch {
        return;
    }
    checkLength(budget, out.length);
    return jsonMayOverflow(out.length, n) ? undefined : out;
}

function listFormatter(before: string, after: string, sep: string): Action {
    const between = after + sep + before;
    const serialized = (value: unknown, budget: Budget, spent = false) => {
        const items = toItems(stringify(value));
        if (!items.length) return "";
        for (let i = 0; i < items.length; i++)
            items[i] = safeValue(budget, items[i] as string);
        if (!spent) spendIterations(budget, items.length);
        checkLength(
            budget,
            joinedLength(items, before.length, after.length, sep.length),
        );
        return before + items.join(between) + after;
    };
    return (value, budget) => {
        if (
            !isProxy ||
            !maxLength ||
            isProxy(value) ||
            !Array.isArray(value) ||
            // Bound the work on huge sparse inputs. The usual serializer
            // handles oversized lists and its own string length limits.
            value.length > 100_000 ||
            Object.getPrototypeOf(value) !== Array.prototype ||
            "toJSON" in value
        )
            return serialized(value, budget);
        // Every fallback below serializes the same array, so it has the
        // same item count. Charge it once, before any item is joined.
        if (value.length) spendIterations(budget, value.length);
        return (
            joinWithoutGetters(value, before, between, after, budget) ??
            serialized(value, budget, true)
        );
    };
}

export function makePlan(nodes: readonly TemplateNode[]): Plan | undefined {
    if (nodes.every((node) => node.kind !== K.Tag)) {
        // Fold literal runs once instead of testing every node on every call.
        let lead = "";
        const fields: TextPlan["fields"] = [];
        let field: TextPlan["fields"][number] | undefined;
        for (const node of nodes) {
            if (node.kind === K.Variable) {
                field = { key: node.name, after: "" };
                fields.push(field);
            } else if (node.kind === K.Text) {
                if (field) field.after += node.value;
                else lead += node.value;
            }
        }
        return { kind: "text", lead, fields };
    }
    // One tag with literal surroundings and an optional leading interpolation.
    let i = 0;
    const lead = nodes[i];
    const before = lead?.kind === K.Text ? lead.value : "";
    if (lead?.kind === K.Text) i++;
    const variable = nodes[i];
    const name = variable?.kind === K.Variable ? variable.name : undefined;
    if (name !== undefined) i++;
    const mid = nodes[i];
    const middle = mid?.kind === K.Text ? mid.value : "";
    if (mid?.kind === K.Text) i++;
    const tag = nodes[i++];
    const end = nodes[i];
    if (
        tag?.kind !== K.Tag ||
        nodes.length > i + 1 ||
        (end && end.kind !== K.Text)
    )
        return;
    const after = end?.value ?? "";
    const [first, body, last] = tag.args;
    if (!first || !body || tag.args.length > 3 || first.nodes.length !== 1)
        return;
    const key = first.nodes[0];
    if (key?.kind !== K.Variable) return;
    const third = literal(last);
    if (third === undefined) return;
    let handle: TaggedPlan["handle"];
    let apply: Action;
    if (tag.name === "if" || tag.name === "unless") {
        const yes = literal(body);
        if (yes === undefined) return;
        const positive = tag.name === "if";
        handle = positive ? ifHandle : unlessHandle;
        apply = (v) =>
            (typeof v === "boolean" ? v : isTruthy(stringify(v))) === positive
                ? yes
                : third;
    } else if (tag.name === "each") {
        const wrapper = itemWrapper(body);
        if (!wrapper) return;
        handle = eachHandle;
        apply = listFormatter(wrapper.before, wrapper.after, third);
    } else return;
    return {
        kind: "tag",
        tag,
        handle,
        variable: key.name,
        apply,
        before,
        name,
        middle,
        after,
    };
}
