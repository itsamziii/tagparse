import { execFileSync } from "node:child_process";
import { cpus } from "node:os";
import { fileURLToPath } from "node:url";
import pkg from "./package.json" with { type: "json" };

// Isolate each engine and case in a fresh process, rotating the first engine.
export function runSuite(script, engines, scenarios, rounds, flags = []) {
    const environment = {
        node: process.version,
        platform: process.platform,
        arch: process.arch,
        cpu: cpus()[0]?.model,
        dependencies: pkg.dependencies,
    };
    const runs = [];
    for (let round = 0; round < rounds; round++) {
        for (const scenario of scenarios) {
            for (const engine of engines) {
                const raw = execFileSync(
                    process.execPath,
                    [...flags, fileURLToPath(script), engine, scenario],
                    { encoding: "utf8" },
                );
                runs.push({ round, scenario, engine, ...JSON.parse(raw) });
            }
        }
        engines.push(engines.shift());
    }
    const summary = [];
    for (const scenario of scenarios) {
        for (const engine of engines) {
            const rows = runs.filter(
                (r) => r.scenario === scenario && r.engine === engine,
            );
            const medians = {};
            for (const key of Object.keys(rows[0])) {
                if (typeof rows[0][key] !== "number" || key === "round")
                    continue;
                const values = rows
                    .map((row) => row[key])
                    .sort((a, b) => a - b);
                const mid = Math.floor(values.length / 2);
                const median =
                    values.length % 2
                        ? values[mid]
                        : (values[mid - 1] + values[mid]) / 2;
                medians[key] = Number(median.toFixed(3));
            }
            summary.push({ scenario, engine, ...medians });
        }
    }
    if (process.argv.includes("--json")) {
        console.log(JSON.stringify({ environment, summary, runs }, null, 2));
    } else {
        console.log(environment);
        console.table(summary);
    }
}
