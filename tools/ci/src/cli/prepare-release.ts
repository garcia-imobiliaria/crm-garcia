// Bumps the root package.json and dates the Unreleased section of CHANGELOG.md and NOVIDADES.md.
// Commits and tags nothing. Usage (from the repository root): bun run release:prepare patch|minor
import { readFileSync, writeFileSync } from "node:fs";

import { nextVersion, promoteNovidades, promoteUnreleased } from "../release";

const manifestText = readFileSync("package.json", "utf8");
const manifest = JSON.parse(manifestText) as { version: string; homepage: string };
const version = nextVersion(manifest.version, process.argv[2] ?? "");
const date = new Date().toISOString().slice(0, 10);
const changelog = promoteUnreleased(readFileSync("CHANGELOG.md", "utf8"), {
	version,
	date,
	repository: manifest.homepage,
});
writeFileSync("CHANGELOG.md", changelog);
writeFileSync(
	"NOVIDADES.md",
	promoteNovidades(readFileSync("NOVIDADES.md", "utf8"), { version, date }),
);
writeFileSync(
	"package.json",
	manifestText.replace(`"version": "${manifest.version}"`, `"version": "${version}"`),
);
console.log(`${manifest.version} -> ${version}`);
