// Gives published GitHub releases a name from .github/release-names.txt.
//
//   node .github/scripts/release-name.mjs check
//     Validates the names file. Runs in CI so a typo can't break a release.
//
//   node .github/scripts/release-name.mjs apply
//     Runs after `changeset publish`. Reads PUBLISHED_PACKAGES (the
//     changesets/action `publishedPackages` output), looks up each version in
//     the names file and retitles its release "v<version>: <name>". When that
//     output is empty, which happened for 2.2.0, it falls back to the version
//     in package.json. Needs GITHUB_REPOSITORY and GH_TOKEN. DRY_RUN=1 prints
//     instead of writing.

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const NAMES_FILE = fileURLToPath(
    new URL("../release-names.txt", import.meta.url),
);
const PACKAGE_FILE = fileURLToPath(
    new URL("../../package.json", import.meta.url),
);
const PACKAGE_NAME = "tagparse";
const LINE = /^(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)\s*:\s*(.+?)\s*$/;

export function parseNames(text) {
    const names = new Map();
    const errors = [];
    const lines = text.split(/\r?\n/);
    for (const [index, raw] of lines.entries()) {
        const line = raw.trim();
        if (line === "" || line.startsWith("#")) continue;
        const match = LINE.exec(line);
        if (!match) {
            errors.push(
                `line ${index + 1}: expected "<version>: <name>", got "${line}"`,
            );
            continue;
        }
        const [, version, name] = match;
        if (names.has(version)) {
            errors.push(`line ${index + 1}: ${version} is named twice`);
            continue;
        }
        names.set(version, name);
    }
    return { names, errors };
}

function readNames() {
    const { names, errors } = parseNames(readFileSync(NAMES_FILE, "utf8"));
    if (errors.length > 0) {
        throw new Error(`Invalid release-names.txt:\n  ${errors.join("\n  ")}`);
    }
    return names;
}

async function github(path, init = {}) {
    return fetch(`https://api.github.com${path}`, {
        ...init,
        headers: {
            accept: "application/vnd.github+json",
            authorization: `Bearer ${process.env.GH_TOKEN}`,
            "x-github-api-version": "2022-11-28",
            ...(init.body ? { "content-type": "application/json" } : {}),
        },
    });
}

async function findRelease(repo, tag) {
    // The release is created moments earlier in the same step; allow for lag.
    for (let attempt = 1; attempt <= 5; attempt++) {
        const response = await github(`/repos/${repo}/releases/tags/${tag}`);
        if (response.ok) return response.json();
        if (response.status !== 404) {
            throw new Error(
                `GET release ${tag}: ${response.status} ${await response.text()}`,
            );
        }
        await new Promise((resolve) => setTimeout(resolve, attempt * 2000));
    }
    throw new Error(`No GitHub release found for tag ${tag}`);
}

// The workflow runs this step only when changesets/action reports a publish.
// The action can still report no packages if it fails to read the publish
// output, so fall back to the version that was just built.
export function publishedPackages(raw, readPackage) {
    const listed = raw?.trim() ? JSON.parse(raw) : [];
    if (Array.isArray(listed) && listed.length > 0) return listed;
    const { name, version } = readPackage();
    console.log(
        `No published packages were reported; using ${name}@${version} from package.json`,
    );
    return [{ name, version }];
}

async function apply() {
    const names = readNames();
    const published = publishedPackages(process.env.PUBLISHED_PACKAGES, () =>
        JSON.parse(readFileSync(PACKAGE_FILE, "utf8")),
    );
    const repo = process.env.GITHUB_REPOSITORY;
    const dryRun = process.env.DRY_RUN === "1";

    for (const { name: pkg, version } of published) {
        if (pkg !== PACKAGE_NAME) continue;
        const tag = `v${version}`;
        const releaseName = names.get(version);
        if (!releaseName) {
            console.log(
                `${tag}: no name in release-names.txt, keeping "${tag}"`,
            );
            continue;
        }
        const title = `${tag}: ${releaseName}`;
        if (dryRun) {
            console.log(`${tag}: would set the release title to "${title}"`);
            continue;
        }
        const release = await findRelease(repo, tag);
        if (release.name === title) {
            console.log(`${tag}: already titled "${title}"`);
            continue;
        }
        const response = await github(`/repos/${repo}/releases/${release.id}`, {
            method: "PATCH",
            body: JSON.stringify({ name: title }),
        });
        if (!response.ok) {
            throw new Error(
                `PATCH release ${tag}: ${response.status} ${await response.text()}`,
            );
        }
        console.log(`${tag}: release titled "${title}"`);
    }
}

const command = process.argv[2];
if (command === "check") {
    const names = readNames();
    console.log(`release-names.txt is valid (${names.size} named versions)`);
} else if (command === "apply") {
    await apply();
} else if (command !== undefined) {
    console.error(`Unknown command "${command}". Use "check" or "apply".`);
    process.exit(1);
}
