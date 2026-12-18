// Checks that the version in package.json is ready and writes its notes for the GitHub Release.
// Usage (from the repository root): bun tools/ci/src/cli/release-notes.ts release-notes.md
import { readFileSync, writeFileSync } from "node:fs";

import { novidadesProblems, releaseNotes, releaseProblems } from "../release";

const [, , output] = process.argv;
if (output === undefined) throw new Error("Inform the output file.");
const { version } = JSON.parse(readFileSync("package.json", "utf8")) as { version: string };
const changelog = readFileSync("CHANGELOG.md", "utf8");
const problems = [
	...releaseProblems(changelog, version),
	...novidadesProblems(readFileSync("NOVIDADES.md", "utf8"), version),
];
if (problems.length > 0) {
	console.error(problems.join("\n"));
	process.exit(1);
}
writeFileSync(output, `${releaseNotes(changelog, version) ?? ""}\n`);
