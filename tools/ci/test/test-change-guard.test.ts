import { describe, expect, test } from "vitest";

import {
	countTestCalls,
	evaluateTestChange,
	isGuardedSource,
	parseNameStatus,
} from "../src/test-change-guard";

import type { ChangedFile, TestCalls } from "../src/test-change-guard";

const noCalls: TestCalls = { added: 0, removed: 0, skipped: 0 };
const file = (path: string, status: ChangedFile["status"] = "M"): ChangedFile => ({ path, status });

describe("evaluateTestChange", () => {
	test("accepts a change that touches no guarded code", () => {
		const verdict = evaluateTestChange({
			files: [file("README.md"), file("apps/web/app/globals.css"), file("docs/plan/STATUS.md")],
			labels: [],
			testCalls: noCalls,
		});
		expect(verdict).toEqual({ ok: true, reasons: [] });
	});

	test.each([
		"apps/web/app/api/[...path]/route.ts",
		"packages/shared/src/contracts/archive.ts",
		"apps/api/src/controllers/imovelController.ts",
	])("rejects guarded code without a test change: %s", (path) => {
		const verdict = evaluateTestChange({ files: [file(path)], labels: [], testCalls: noCalls });
		expect(verdict.ok).toBe(false);
		expect(verdict.reasons.join(" ")).toMatch(/test/i);
	});

	test.each([
		"apps/api/test/stack/properties.test.ts",
		"e2e/specs/contacts.spec.ts",
		"packages/shared/test/contracts.test.ts",
	])("accepts guarded code with a test change: %s", (testPath) => {
		const verdict = evaluateTestChange({
			files: [file("apps/api/src/controllers/imovelController.ts"), file(testPath)],
			labels: [],
			testCalls: { added: 1, removed: 0, skipped: 0 },
		});
		expect(verdict.ok).toBe(true);
	});

	test("the no-tests-needed label lets guarded code through", () => {
		const verdict = evaluateTestChange({
			files: [file("apps/api/src/x.ts")],
			labels: ["no-tests-needed"],
			testCalls: noCalls,
		});
		expect(verdict.ok).toBe(true);
	});

	test("a deleted test file does not count as a test change", () => {
		const verdict = evaluateTestChange({
			files: [file("apps/api/src/x.ts"), file("apps/api/test/x.test.ts", "D")],
			labels: [],
			testCalls: { added: 0, removed: 3, skipped: 0 },
		});
		expect(verdict.ok).toBe(false);
	});

	test("rejects a change that removes more test calls than it adds", () => {
		const verdict = evaluateTestChange({
			files: [file("apps/api/test/stack/a.test.ts")],
			labels: [],
			testCalls: { added: 1, removed: 3, skipped: 0 },
		});
		expect(verdict.ok).toBe(false);
		expect(verdict.reasons.join(" ")).toMatch(/removed/i);
	});

	test("the test-removal-approved label allows a net removal", () => {
		const verdict = evaluateTestChange({
			files: [file("apps/api/test/stack/a.test.ts")],
			labels: ["test-removal-approved"],
			testCalls: { added: 0, removed: 2, skipped: 0 },
		});
		expect(verdict.ok).toBe(true);
	});

	test("rejects newly skipped tests", () => {
		const verdict = evaluateTestChange({
			files: [file("e2e/specs/a.spec.ts")],
			labels: [],
			testCalls: { added: 1, removed: 0, skipped: 1 },
		});
		expect(verdict.ok).toBe(false);
		expect(verdict.reasons.join(" ")).toMatch(/skip/i);
	});

	test("reports every reason, not only the first", () => {
		const verdict = evaluateTestChange({
			files: [file("apps/api/src/x.ts")],
			labels: [],
			testCalls: { added: 0, removed: 1, skipped: 1 },
		});
		expect(verdict.reasons.length).toBeGreaterThanOrEqual(3);
	});
});

describe("isGuardedSource", () => {
	test.each([
		"apps/api/src/services/imovelService.ts",
		"apps/web/app/api/[...path]/route.ts",
		"packages/shared/src/contracts/closing.ts",
	])("guards %s", (path) => {
		expect(isGuardedSource(path)).toBe(true);
	});

	test.each([
		"packages/core/src/properties/create.ts",
		"apps/web/components/ImovelForm.tsx",
		"packages/shared/src/index.ts",
	])("does not guard %s", (path) => {
		expect(isGuardedSource(path)).toBe(false);
	});
});

describe("countTestCalls", () => {
	const diff = (path: string, body: string[]) =>
		[
			`diff --git a/${path} b/${path}`,
			`--- a/${path}`,
			`+++ b/${path}`,
			"@@ -1,3 +1,3 @@",
			...body,
		].join("\n");

	test("counts added and removed test and it calls in test files", () => {
		const text = diff("apps/api/test/a.test.ts", [
			'+test("new one", () => {',
			'+\tit("another", () => {',
			'-test("old one", () => {',
			" unchanged line",
		]);
		expect(countTestCalls(text)).toEqual({ added: 2, removed: 1, skipped: 0 });
	});

	test("ignores test-like text outside test files", () => {
		const text = diff("apps/api/src/x.ts", [
			'+test("not a test file", () => {',
			'-it("also not", 1)',
		]);
		expect(countTestCalls(text)).toEqual({ added: 0, removed: 0, skipped: 0 });
	});

	test("counts added skip and fixme calls as skipped, not as added tests", () => {
		const text = diff("e2e/specs/a.spec.ts", [
			'+test.skip("later", async () => {',
			'+test.fixme("broken", async () => {',
			'+test("real", async () => {',
		]);
		expect(countTestCalls(text)).toEqual({ added: 1, removed: 0, skipped: 2 });
	});

	test("counts test.each and describe-less indented calls", () => {
		const text = diff("packages/shared/test/a.test.ts", [
			"+\ttest.each([1, 2])('case %s', (n) => {",
			"-\ttest.each([1])('case', (n) => {",
		]);
		expect(countTestCalls(text)).toEqual({ added: 1, removed: 1, skipped: 0 });
	});

	test("does not count the +++ and --- header lines", () => {
		const text = diff("apps/api/test/a.test.ts", []);
		expect(countTestCalls(text)).toEqual({ added: 0, removed: 0, skipped: 0 });
	});

	test("tracks the file across several files in one diff", () => {
		const text = [
			diff("apps/api/test/a.test.ts", ['+test("a", () => {']),
			diff("apps/api/src/b.ts", ['+test("b", () => {']),
			diff("e2e/specs/c.spec.ts", ['-test("c", () => {']),
		].join("\n");
		expect(countTestCalls(text)).toEqual({ added: 1, removed: 1, skipped: 0 });
	});
});

describe("parseNameStatus", () => {
	test("parses added, modified and deleted files", () => {
		expect(parseNameStatus("A\ta.ts\nM\tdir/b.ts\nD\tc.ts\n")).toEqual([
			{ path: "a.ts", status: "A" },
			{ path: "dir/b.ts", status: "M" },
			{ path: "c.ts", status: "D" },
		]);
	});

	test("a rename keeps the new path and the status R", () => {
		expect(parseNameStatus("R087\told/name.ts\tnew/name.ts\n")).toEqual([
			{ path: "new/name.ts", status: "R" },
		]);
	});

	test("ignores blank lines and unknown statuses", () => {
		expect(parseNameStatus("\nT\tlink\nM\tx.ts\n\n")).toEqual([{ path: "x.ts", status: "M" }]);
	});
});
