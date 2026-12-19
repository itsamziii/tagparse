import { describe, expect, it } from "vitest";
import {
    builtinTags,
    defineStructuralTag,
    parse,
    RenderError,
    render,
    Template,
} from "../src/index.js";

const tags = builtinTags;
const roster = Template.compile("Team {each:{list}|[{it}]| / }");

describe("prepared record rendering", () => {
    it("keeps getters and nested serialization interleaved and uses original JSON keys", () => {
        const trace: string[] = [];
        const list = Object.defineProperties([], {
            0: {
                get() {
                    trace.push("first");
                    return "x";
                },
            },
            1: {
                get() {
                    trace.push("second");
                    return {
                        toJSON(key: string) {
                            trace.push(key);
                            return { key };
                        },
                    };
                },
            },
            2: {
                get() {
                    trace.push("last");
                    return "y";
                },
            },
        });
        expect(roster.render({ tags, variables: { list } })).toBe(
            'Team [x] / [{"key":"1"}] / [y]',
        );
        expect(trace).toEqual(["first", "second", "1", "last"]);
    });
    it("honors length snapshots, sparse elements and JSON primitive conversions", () => {
        const list: unknown[] = [
            "x",
            false,
            NaN,
            Infinity,
            -0,
            undefined,
            null,
            Symbol("x"),
            true,
        ];
        Object.defineProperty(list, 0, {
            get() {
                list.push("ignored");
                return "x";
            },
        });
        expect(roster.render({ tags, variables: { list } })).toBe(
            "Team [x] / [false] / [] / [] / [0] / [] / [] / [] / [true]",
        );
        expect(list).toHaveLength(10);
    });
    it("discards partial output on failed serialization without replaying any reads", () => {
        for (const mode of ["cycle", "bigint", "throw"]) {
            const list: unknown[] = ["ok", 0, "unread"];
            let reads = 0;
            Object.defineProperty(list, 1, {
                get() {
                    reads++;
                    if (mode === "throw") throw Error("bad item");
                    return mode === "cycle" ? { nested: list } : 3n;
                },
            });
            Object.defineProperty(list, 2, {
                get() {
                    reads++;
                    return "bad";
                },
            });
            expect(roster.render({ tags, variables: { list } })).toBe("Team ");
            expect(reads).toBe(1);
        }
    });
    it("observes exactly the same proxy operations as the general interpreter", () => {
        function run(compiled: boolean) {
            const trace: string[] = [];
            const list = new Proxy(["x", "y"], {
                get(a, key) {
                    trace.push(String(key));
                    return Reflect.get(a, key);
                },
                getPrototypeOf(a) {
                    trace.push("prototype");
                    return Reflect.getPrototypeOf(a);
                },
            });
            const options = { tags, variables: { list } };
            const value = compiled
                ? roster.render(options)
                : render(parse(roster.source).template, options);
            return { value, trace };
        }
        expect(run(true)).toEqual(run(false));
    });
    it("defers to custom serializers and never calls an input's join method", () => {
        const list = Object.assign(["a"], {
            join: null,
            toJSON: () => ["b", "c"],
        });
        expect(roster.render({ tags, variables: { list } })).toBe(
            "Team [b] / [c]",
        );
        const second = Object.assign(["j", "k"], { join: () => "wrong" });
        expect(roster.render({ tags, variables: { list: second } })).toBe(
            "Team [j] / [k]",
        );
    });
    it("resolves overrides after the prefix and never replays it", () => {
        const tpl = Template.compile("Hi {name} {if:{flag}|yes|no}!");
        const events: string[] = [];
        const custom = defineStructuralTag(() => {
            events.push("custom");
            return "changed";
        });
        let current = tags.if;
        const options = {
            tags: {
                get if() {
                    events.push("handler");
                    return current;
                },
            },
            variables: {
                get name() {
                    events.push("name");
                    current = custom;
                    return "Jo";
                },
                get flag() {
                    events.push("flag");
                    return true;
                },
            },
        };
        expect(tpl.render(options)).toBe("Hi Jo changed!");
        expect(events).toEqual(["name", "handler", "custom"]);
        expect(
            tpl.render({ tags, variables: { name: "Jo", flag: "no" } }),
        ).toBe("Hi Jo no!");
    });
    it("wraps throwing handler accessors with the original error and span", () => {
        const reason = Error("marker");
        const each = {
            get structural(): true {
                throw reason;
            },
            handle: tags.each.handle,
        };
        expect(() =>
            roster.render({ tags: { each }, variables: { list: ["x"] } }),
        ).toThrow(
            expect.objectContaining({
                name: "RenderError",
                cause: reason,
                tagName: "each",
            }),
        );
        expect(() =>
            roster.render({
                tags,
                variables: {
                    get list() {
                        throw reason;
                    },
                },
            }),
        ).toThrow(RenderError);
    });
    it("retains hooks that appear during lookup and honors lazy records", () => {
        const tpl = Template.compile("{user} {unless:{disabled}|ON|OFF}");
        const calls: string[] = [];
        const options = {
            tags,
            variables: {
                user() {
                    calls.push("user");
                    return "Jo";
                },
            },
            get onMissingVariable() {
                calls.push("hook");
                return calls.length < 3
                    ? undefined
                    : (name: string) => {
                          calls.push(name);
                          return "true";
                      };
            },
        };
        expect(tpl.render(options)).toBe("Jo OFF");
        expect(calls).toEqual(["hook", "user", "hook", "disabled"]);
    });
    it("renders through wrappers and after the compiled tree is replaced", () => {
        const tpl = Template.compile("Hi {a}");
        const options = { variables: { a: "x" } };
        expect(new Proxy(tpl, {}).render(options)).toBe("Hi x");
        expect(Object.create(tpl).render(options)).toBe("Hi x");
        Object.assign(tpl, { compiled: Template.compile("Bye {a}").compiled });
        expect(tpl.render(options)).toBe("Bye x");
    });
    it("reads the compiled tree once per render", () => {
        const hello = Template.compile("Hello {name}");
        const bye = Template.compile("Bye {name}").compiled;
        let reads = 0;
        const wrapper = new Proxy(hello, {
            get(target, key, receiver) {
                if (key !== "compiled")
                    return Reflect.get(target, key, receiver);
                return ++reads === 1 ? bye : target.compiled;
            },
        });
        expect(wrapper.render({ variables: { name: "Alice" } })).toBe(
            "Bye Alice",
        );
        expect(reads).toBe(1);
    });
    it("keeps a list whose items nest deeper than a proxy can serialize", () => {
        let nested: unknown = "end";
        for (let i = 0; i < 3000; i++) nested = [nested];
        const tpl = Template.compile("{each:{x}|[{it}]|,}");
        const options = { tags, variables: { x: ["hello", nested] } };
        expect(tpl.render(options)).toBe(render(tpl.compiled, options));
        expect(tpl.render(options).length).toBeGreaterThan(0);
    });
    // These cases check behaviour past the render limits, so turn them off.
    const unlimited = { maxOutputLength: Infinity, maxIterations: Infinity };
    it("matches 2.1.0 when separators overflow and a later element throws", () => {
        const x = Array(10_000).fill("");
        Object.defineProperty(x, 0, { get: () => "first" });
        Object.defineProperty(x, 9_999, {
            get() {
                throw new Error("late");
            },
        });
        const tpl = Template.compile(`{each:{x}|{it}|${"a".repeat(55_000)}}`);
        expect(tpl.render({ tags, variables: { x }, ...unlimited })).toBe("");
    });
    it("matches 2.1.0 when plain items overflow the string limit", () => {
        const big = "x".repeat(2 ** 28);
        const tpl = Template.compile("{each:{x}|{it}|,}");
        expect(
            tpl.render({
                tags,
                variables: { x: [big, big, "y"] },
                ...unlimited,
            }),
        ).toBe("");
    });
    describe("matches the standalone renderer when a getter changes the list", () => {
        const tpl = Template.compile("{each:{x}|[{it}]|,}");
        const both = (make: () => unknown[]) => [
            tpl.render({ tags, variables: { x: make() } }),
            render(tpl.compiled, { tags, variables: { x: make() } }),
        ];
        it("truncates the list", () => {
            const [prepared, reference] = both(() => {
                const x: unknown[] = ["first", 0, "third"];
                Object.defineProperty(x, 1, {
                    configurable: true,
                    get() {
                        x.length = 1;
                        return { id: 1 };
                    },
                });
                return x;
            });
            expect(reference).toBe('[first],[{"id":1}],[]');
            expect(prepared).toBe(reference);
        });
        it("caches its value and appends an element", () => {
            const [prepared, reference] = both(() => {
                const x: unknown[] = ["first", 0];
                Object.defineProperty(x, 1, {
                    configurable: true,
                    get() {
                        Object.defineProperty(x, 1, { value: "cached" });
                        x.push({ late: true });
                        return { id: 1 };
                    },
                });
                return x;
            });
            expect(prepared).toBe(reference);
        });
        it("precedes deeply nested items", () => {
            const [prepared, reference] = both(() => {
                let nested: unknown = "end";
                for (let i = 0; i < 3000; i++) nested = [nested];
                const x: unknown[] = [0, nested];
                Object.defineProperty(x, 0, { get: () => "hello" });
                return x;
            });
            expect(reference.length).toBeGreaterThan(0);
            expect(prepared).toBe(reference);
        });
    });
    it("matches 2.1.0 when items and separators overflow before a throwing getter", () => {
        const big = "x".repeat(2 ** 27);
        const x: unknown[] = [0, big, big, 0];
        Object.defineProperty(x, 0, { get: () => big });
        Object.defineProperty(x, 3, {
            get() {
                throw new Error("late");
            },
        });
        const tpl = Template.compile(`{each:{x}|{it}|${"a".repeat(2 ** 27)}}`);
        expect(tpl.render({ tags, variables: { x }, ...unlimited })).toBe("");
        // About 4s normally, 35s+ under v8 coverage in CI.
    }, 120_000);
    it("matches 2.1.0 when only the escaped JSON form overflows", () => {
        const item = "\u0000".repeat(90_000);
        const tpl = Template.compile("{each:{x}|{it}|,}");
        const x = Array(1000).fill(item);
        const options = { tags, variables: { x }, ...unlimited };
        const prepared = tpl.render(options);
        const reference = render(tpl.compiled, options);
        expect(prepared.length).toBe(reference.length);
        expect(prepared === reference).toBe(true);
    });
    it("reads each element once when separators overflow the string limit", () => {
        let reads = 0;
        const x = Array(10_000).fill("");
        Object.defineProperty(x, 0, {
            get() {
                if (++reads > 1) throw new Error("read twice");
                return "first";
            },
        });
        const tpl = Template.compile(`{each:{x}|{it}|${"a".repeat(55_000)}}`);
        expect(() =>
            tpl.render({ tags, variables: { x }, ...unlimited }),
        ).toThrow(/Invalid string length/);
        expect(reads).toBe(1);
    });
    it("reuses plain templates without retaining values between renders", () => {
        const tpl = Template.compile("{x}{x}-{y}!");
        let calls = 0;
        expect(tpl.render({ variables: { x: () => ++calls, y: ["a"] } })).toBe(
            '12-["a"]!',
        );
        expect(
            tpl.render({ variables: Object.create({ x: "inherited" }) }),
        ).toBe("-!");
        expect(tpl.render({ variables: { x: "a", y: "b" } })).toBe("aa-b!");
    });
});
