// Fails when a change breaks the test-first rules. Usage (from the repository root):
//   GUARD_BASE=origin/main [GUARD_HEAD=HEAD] [GUARD_LABELS=a,b] bun tools/ci/src/cli/test-change-guard.ts
import { execFileSync } from "node:child_process";

import { countTestCalls, evaluateTestChange, parseNameStatus } from "../test-change-guard";

const base = process.env.GUARD_BASE;
const head = process.env.GUARD_HEAD ?? "HEAD";
const labels = (process.env.GUARD_LABELS ?? "")
	.split(",")
	.map((label) => label.trim())
	.filter(Boolean);
if (base === undefined) {
	console.error("Defina GUARD_BASE (por exemplo origin/main).");
	process.exit(2);
}

/**
 * Runs git and returns its output.
 *
 * @param args - Arguments after `git`.
 *
 * @returns Standard output.
 */
const git = (...args: string[]) =>
	execFileSync("git", args, { encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });

const range = `${base}...${head}`;
const verdict = evaluateTestChange({
	files: parseNameStatus(git("diff", "--name-status", range)),
	labels,
	testCalls: countTestCalls(git("diff", "-U0", range)),
});
if (verdict.ok) {
	console.log(`Test-first guard: ok (${range}).`);
} else {
	console.error(`Test-first guard: failed (${range}).`);
	for (const reason of verdict.reasons) console.error(`- ${reason}`);
	process.exit(1);
}
