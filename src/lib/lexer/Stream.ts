import type { Position } from "../../types.js";

/** Scan UTF-16 directly while reporting source positions in Unicode code points. */
export class Stream {
    private index = 0;
    private units = 0;
    private line = 1;
    private column = 1;
    private points?: number[];

    public constructor(private readonly input: string) {}

    // Only public callers that need random access pay for an index.
    private get codePoints(): number[] {
        this.points ??= Array.from(this.input, (ch) => ch.codePointAt(0) ?? -1);
        return this.points;
    }

    public get length(): number {
        return this.codePoints.length;
    }

    /** UTF-16 offset for slicing the original string, unlike position.offset. */
    public get codeUnitOffset(): number {
        return this.units;
    }

    public get position(): Position {
        return { line: this.line, column: this.column, offset: this.index };
    }

    /** Look at the current code point without consuming. -1 at EOF. */
    public peek(offset = 0): number {
        if (offset !== 0) return this.codePoints[this.index + offset] ?? -1;
        return this.input.codePointAt(this.units) ?? -1;
    }

    /** Compare delimiters without splitting surrogate pairs. */
    public matches(chars: readonly number[]): boolean {
        let at = this.units;
        for (let i = 0; i < chars.length; i++) {
            const cp = this.input.codePointAt(at);
            if (cp === undefined || cp !== chars[i]) return false;
            at += cp > 0xffff ? 2 : 1;
        }
        return true;
    }

    public advance(): number {
        const cp = this.peek();
        if (cp === -1) return -1;
        this.units += cp > 0xffff ? 2 : 1;
        this.index++;
        if (cp === 0x0a) {
            this.line++;
            this.column = 1;
        } else {
            this.column++;
        }
        return cp;
    }

    public advanceN(n: number): string {
        const start = this.units;
        for (let i = 0; i < n; i++) {
            if (this.advance() === -1) break;
        }
        return this.input.slice(start, this.units);
    }

    public eof(): boolean {
        return this.units >= this.input.length;
    }
}
