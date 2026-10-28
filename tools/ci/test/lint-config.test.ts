import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, test } from "vitest";

const root = join(import.meta.dirname, "../../..");

/** Workspace folders from the root `package.json`, with `apps/*` expanded. */
function workspaces(): string[] {
	const manifest: unknown = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
	if (typeof manifest !== "object" || manifest === null || !("workspaces" in manifest))
		throw new Error("Root package.json without workspaces.");
	const declared = manifest.workspaces;
	if (!Array.isArray(declared)) throw new Error("Root workspaces is not a list.");
	return declared.flatMap((entry: unknown) => {
		if (typeof entry !== "string") return [];
		if (!entry.endsWith("/*")) return [entry];
		const parent = entry.slice(0, -2);
		return readdirSync(join(root, parent))
			.map((name) => `${parent}/${name}`)
			.filter((path) => existsSync(join(root, path, "package.json")));
	});
}

describe("shared ESLint rules", () => {
	test.each(workspaces())(
		"%s applies the quality rules and the inline-disable ban",
		(workspace) => {
			const config = readFileSync(join(root, workspace, "eslint.config.mjs"), "utf8");
			expect(config).toContain("eslint.quality.mjs");
			expect(config).toContain("...qualityRules");
			expect(config).toContain("linterOptions: qualityLinterOptions");
		},
	);
});
