// Prints `so_notas=true` when the pull request only prepares a release (../release-diff.ts), for
// ci.yml to skip the slow jobs. Usage (from the repository root):
//   DIFF_BASE=origin/dev bun tools/ci/src/cli/release-diff.ts >> "$GITHUB_OUTPUT"
import { execFileSync } from "node:child_process";

import { onlyReleaseNotes } from "../release-diff";

const base = process.env.DIFF_BASE;
if (base === undefined) {
	console.error("Defina DIFF_BASE (por exemplo origin/dev).");
	process.exit(2);
}

/**
 * Runs `git diff` between the base and HEAD.
 *
 * @param args - Extra arguments.
 *
 * @returns Standard output.
 */
const diff = (...args: string[]) =>
	execFileSync("git", ["diff", "--no-renames", `${base}...HEAD`, ...args], { encoding: "utf8" });

const soNotas = onlyReleaseNotes({
	files: diff("--name-only").split("\n").filter(Boolean),
	packageDiff: diff("-U0", "--", "package.json"),
});
console.log(`so_notas=${String(soNotas)}`);
