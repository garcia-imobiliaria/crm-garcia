/** One file of a change, as `git diff --name-status` reports it. */
export interface ChangedFile {
	path: string;
	status: "A" | "M" | "D" | "R";
}

/** What the guard needs to judge a change. */
export interface GuardInput {
	files: ChangedFile[];

	/** Pull request labels. */
	labels: string[];

	/** Test calls added, removed and skipped in test files, from {@link countTestCalls}. */
	testCalls: TestCalls;
}

/** Test calls in a diff. */
export interface TestCalls {
	added: number;
	removed: number;
	skipped: number;
}

/** The guard's decision and the reasons for a rejection. */
export interface Verdict {
	ok: boolean;
	reasons: string[];
}

/** Server code, the panel's API proxy and the shared contracts: changes here need a test change. */
const GUARDED_PREFIXES = ["apps/api/src/", "apps/web/app/api/", "packages/shared/src/contracts/"];

/**
 * Whether a path is code whose change must come with a test change.
 *
 * @param path - Repository-relative path.
 *
 * @returns True for server code, route handlers and shared contracts.
 */
export function isGuardedSource(path: string): boolean {
	return GUARDED_PREFIXES.some((prefix) => path.startsWith(prefix));
}

/**
 * Whether a path is a test file.
 *
 * @param path - Repository-relative path.
 *
 * @returns True for files under a `test` or `specs` folder and for `*.test.ts` and `*.spec.ts`.
 */
export function isTestFile(path: string): boolean {
	return /(^|\/)(test|specs)\//.test(path) || /\.(test|spec)\.[cm]?[jt]sx?$/.test(path);
}

/**
 * Judges a change against the test-first rules: guarded code needs a test change, tests are not
 * removed or skipped. Labels are the human-reviewed escape hatches.
 *
 * @param input - What changed.
 * @param input.files - Changed files.
 * @param input.labels - Pull request labels.
 * @param input.testCalls - Test calls added, removed and skipped.
 *
 * @returns Whether the change passes, with every reason it does not.
 */
export function evaluateTestChange({ files, labels, testCalls }: GuardInput): Verdict {
	const reasons: string[] = [];
	const touchesGuarded = files.some((file) => file.status !== "D" && isGuardedSource(file.path));
	const touchesTests = files.some((file) => file.status !== "D" && isTestFile(file.path));
	if (touchesGuarded && !touchesTests && !labels.includes("no-tests-needed"))
		reasons.push(
			"Guarded code changed without a test change. Write the test first (see AGENTS.md, Test-first) or, for a change with no behavior, ask a human to add the label no-tests-needed.",
		);
	const removalApproved = labels.includes("test-removal-approved");
	if (testCalls.removed > testCalls.added && !removalApproved)
		reasons.push(
			`${String(testCalls.removed - testCalls.added)} more test call(s) removed than added. Do not delete tests to get green; a human may add the label test-removal-approved.`,
		);
	if (testCalls.skipped > 0 && !removalApproved)
		reasons.push(
			`${String(testCalls.skipped)} test(s) newly skipped (skip or fixme). Fix the test instead of skipping it.`,
		);
	return { ok: reasons.length === 0, reasons };
}

const TEST_CALL = /^[+-]\s*(?:test|it)(?:\.(\w+))?\s*\(/;

/**
 * Counts test calls added, removed and skipped in the test files of a unified diff.
 *
 * @param diff - Output of `git diff` with at least zero lines of context.
 *
 * @returns Added, removed and newly skipped test calls (a skipped call is not counted as added).
 */
export function countTestCalls(diff: string): TestCalls {
	const counts: TestCalls = { added: 0, removed: 0, skipped: 0 };
	let inTestFile = false;
	for (const line of diff.split("\n")) {
		const header = /^diff --git a\/.+ b\/(.+)$/.exec(line);
		if (header?.[1] !== undefined) {
			inTestFile = isTestFile(header[1]);
			continue;
		}
		if (!inTestFile || line.startsWith("+++") || line.startsWith("---")) continue;
		const call = TEST_CALL.exec(line);
		if (!call) continue;
		const modifier = call[1];
		if (line.startsWith("-")) counts.removed++;
		else if (modifier === "skip" || modifier === "fixme") counts.skipped++;
		else counts.added++;
	}
	return counts;
}

/**
 * Parses `git diff --name-status`: one `STATUS<TAB>path` line per file, and for a rename
 * `R<score><TAB>old<TAB>new`, of which the new path is kept.
 *
 * @param text - Output of `git diff --name-status`.
 *
 * @returns The changed files; unknown statuses (type changes, unmerged) are ignored.
 */
export function parseNameStatus(text: string): ChangedFile[] {
	const files: ChangedFile[] = [];
	for (const line of text.split("\n")) {
		const [code, ...paths] = line.split("\t");
		const path = paths.at(-1);
		const status = code?.[0];
		if (
			path === undefined ||
			(status !== "A" && status !== "M" && status !== "D" && status !== "R")
		)
			continue;
		files.push({ path, status });
	}
	return files;
}
