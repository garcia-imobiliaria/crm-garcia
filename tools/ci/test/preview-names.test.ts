import { describe, expect, test } from "vitest";

import { previewNames } from "../src/preview-names";

describe("previewNames", () => {
	test("dev is staging and uses the dev database branch itself", () => {
		expect(previewNames({ branch: "dev", prefix: "crm-garcia" })).toEqual({
			environment: "staging",
			neonBranch: "dev",
			panelHost: "crm-garcia-staging.vercel.app",
			storagePrefix: "staging",
		});
	});

	test("a feature branch gets its own database branch and panel host", () => {
		expect(previewNames({ branch: "feat/vercel-previews", prefix: "crm-garcia" })).toEqual({
			environment: "preview",
			neonBranch: "preview/feat-vercel-previews",
			panelHost: "crm-garcia-feat-vercel-previews.vercel.app",
			storagePrefix: "preview/feat-vercel-previews",
		});
	});

	test("lowercases and collapses anything that is not a letter or digit", () => {
		const names = previewNames({ branch: "Fix/Contratos__PDF--v2.", prefix: "crm" });
		expect(names.neonBranch).toBe("preview/fix-contratos-pdf-v2");
		expect(names.panelHost).toBe("crm-fix-contratos-pdf-v2.vercel.app");
	});

	test("keeps the host label within 63 characters and distinct for long branches", () => {
		const longa = `feat/${"a".repeat(80)}-one`;
		const outra = `feat/${"a".repeat(80)}-two`;
		const primeiro = previewNames({ branch: longa, prefix: "crm-garcia" }).panelHost;
		const segundo = previewNames({ branch: outra, prefix: "crm-garcia" }).panelHost;
		const rotulo = primeiro.replace(/\.vercel\.app$/, "");
		expect(rotulo.length).toBeLessThanOrEqual(63);
		expect(rotulo).toMatch(/^crm-garcia-feat-a+-[0-9a-f]{6}$/);
		expect(primeiro).not.toBe(segundo);
	});

	test("a branch named staging cannot take the staging host", () => {
		const names = previewNames({ branch: "staging", prefix: "crm-garcia" });
		expect(names.panelHost).not.toBe("crm-garcia-staging.vercel.app");
		expect(names.neonBranch).toBe("preview/staging");
		expect(names.storagePrefix).toBe("preview/staging");
	});

	test("the storage prefix is a valid key start for every branch", () => {
		for (const branch of ["dev", "Fix/Contratos__PDF--v2.", `feat/${"a".repeat(80)}`, "staging"])
			expect(previewNames({ branch, prefix: "crm" }).storagePrefix).toMatch(
				/^[a-z0-9][a-z0-9_-]*(?:\/[a-z0-9][a-z0-9_-]*)*$/,
			);
	});

	test("rejects a prefix that is not a DNS label part", () => {
		expect(() => previewNames({ branch: "dev", prefix: "CRM Garcia" })).toThrow(/prefix/);
		expect(() => previewNames({ branch: "dev", prefix: "" })).toThrow(/prefix/);
		expect(() => previewNames({ branch: "dev", prefix: "a".repeat(41) })).toThrow(/prefix/);
	});

	test("rejects a branch with no letters or digits", () => {
		expect(() => previewNames({ branch: "///", prefix: "crm" })).toThrow(/branch/);
	});
});
