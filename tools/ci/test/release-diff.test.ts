import { describe, expect, test } from "vitest";

import { onlyReleaseNotes } from "../src/release-diff";

/** `package.json` in a diff with no context lines, as `git diff -U0` prints it. */
const packageDiff = (...lines: string[]) =>
	[
		"diff --git a/package.json b/package.json",
		"index 1111111..2222222 100644",
		"--- a/package.json",
	]
		.concat("+++ b/package.json", "@@ -3 +3 @@", ...lines)
		.join("\n");

const versao = packageDiff('-\t"version": "0.8.0",', '+\t"version": "0.9.0",');
const arquivos = ["CHANGELOG.md", "NOVIDADES.md", "package.json"];

describe("onlyReleaseNotes", () => {
	test("accepts what release:prepare changes: the version and the two notes", () => {
		expect(onlyReleaseNotes({ files: arquivos, packageDiff: versao })).toBe(true);
	});

	test("refuses any other file, wherever it is", () => {
		for (const outro of [
			"apps/web/app/page.tsx",
			"bun.lock",
			"docs/README.md",
			"apps/web/package.json",
		])
			expect(onlyReleaseNotes({ files: [...arquivos, outro], packageDiff: versao }), outro).toBe(
				false,
			);
	});

	test("refuses another line of package.json changing with the version", () => {
		const dependencia = packageDiff(
			'-\t"version": "0.8.0",',
			'+\t"version": "0.9.0",',
			"@@ -40 +40 @@",
			'-\t\t"zod": "4.1.0"',
			'+\t\t"zod": "4.2.0"',
		);
		expect(onlyReleaseNotes({ files: arquivos, packageDiff: dependencia })).toBe(false);
	});

	test("refuses a line added beside the version", () => {
		const script = packageDiff(
			'-\t"version": "0.8.0",',
			'+\t"version": "0.9.0",',
			'+\t"type": "module",',
		);
		expect(onlyReleaseNotes({ files: arquivos, packageDiff: script })).toBe(false);
	});

	test("refuses a version that is not the root one", () => {
		const aninhada = packageDiff('-\t\t"version": "1.0.0"', '+\t\t"version": "2.0.0"');
		expect(onlyReleaseNotes({ files: arquivos, packageDiff: aninhada })).toBe(false);
	});

	test("refuses notes without a version, an empty change and an unreadable diff", () => {
		expect(onlyReleaseNotes({ files: ["CHANGELOG.md", "NOVIDADES.md"], packageDiff: "" })).toBe(
			false,
		);
		expect(onlyReleaseNotes({ files: [], packageDiff: "" })).toBe(false);
		expect(onlyReleaseNotes({ files: arquivos, packageDiff: "" })).toBe(false);
	});
});
