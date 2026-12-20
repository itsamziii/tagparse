import { defineConfig } from "vitest/config";

export default defineConfig({
    test: {
        // Vitest 3+ fails a synchronous test that runs past its timeout, which
        // Vitest 2 never enforced. The limit tests build 100+ MB strings and run
        // for several seconds, longer still under coverage.
        testTimeout: 30_000,
        coverage: {
            provider: "v8",
            include: ["src/**"],
            // Barrel files are pure re-exports — nothing meaningful to cover.
            exclude: ["src/index.ts", "src/discord.ts"],
            reporter: ["text", "text-summary", "html", "lcov"],
            thresholds: {
                statements: 75,
                branches: 70,
                functions: 60,
                lines: 75,
            },
        },
    },
});
