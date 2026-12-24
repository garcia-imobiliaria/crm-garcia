import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { ESLint } from "eslint";
import { beforeAll, describe, expect, test } from "vitest";

const root = join(import.meta.dirname, "../../..");

/** Workspace folders from the root `package.json`, with `apps/*` expanded. */
function workspaces(): string[] {
	const manifest: unknown = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
	if (typeof manifest !== "object" || manifest === null || !("workspaces" in manifest))
		throw new Error("Root package.json without workspaces.");
	const declared = manifest.workspaces;
	if (!Array.isArray(declared)) throw new TypeError("Root workspaces is not a list.");
	return declared.flatMap((entry: unknown) => {
		if (typeof entry !== "string") return [];
		if (!entry.endsWith("/*")) return [entry];
		const parent = entry.slice(0, -2);
		return readdirSync(join(root, parent))
			.map((name) => `${parent}/${name}`)
			.filter((path) => existsSync(join(root, path, "package.json")));
	});
}

/** Severity `error` as ESLint normalizes it in a calculated config. */
const ERROR = 2;

/** Quality rules every TypeScript file must get as errors. */
const QUALITY_RULES = [
	"id-length",
	"unicorn/name-replacements",
	"unicorn/catch-error-name",
	"no-restricted-syntax",
	"eqeqeq",
	"@typescript-eslint/no-non-null-assertion",
	"@typescript-eslint/switch-exhaustiveness-check",
];

describe("shared ESLint rules", () => {
	const eslint = new ESLint({ cwd: root });

	// Loading the config imports every plugin (Next.js, typescript-eslint, unicorn), which can
	// take longer than a test's timeout on a busy CI runner; each case then reads it from cache.
	beforeAll(async () => {
		await eslint.calculateConfigForFile("probe.ts");
	}, 60_000);

	/** Messages of the naming rule for a probe source, linted as an existing file of this workspace. */
	async function namingMessages(source: string): Promise<string[]> {
		const [result] = await eslint.lintText(source, {
			filePath: join(import.meta.dirname, "lint-config.test.ts"),
		});
		return (result?.messages ?? [])
			.filter((message) => message.ruleId === "unicorn/name-replacements")
			.map((message) => message.message);
	}

	test.each([
		["err", "`error`"],
		["btn", "`button`"],
		["qtd", "`quantidade`"],
		["cfg", "`configuracao`"],
	])(
		"rejects the abbreviation %s and suggests %s",
		async (name, suggestion) => {
			const messages = await namingMessages(`export const ${name} = 1;\n`);
			expect(messages).toHaveLength(1);
			expect(messages[0]).toContain(suggestion);
		},
		60_000,
	);

	test("suggests only the pt-BR word for cfg", async () => {
		const [message] = await namingMessages("export const cfg = 1;\n");
		expect(message).not.toContain("`config`");
	}, 60_000);

	test.each([
		"req",
		"res",
		"props",
		"params",
		"ref",
		"refs",
		"ctx",
		"db",
		"env",
		"args",
		"ver",
		"reqBody",
		"capaDbId",
		"configuration",
		"application",
		"applications",
	])(
		"keeps the name %s",
		async (name) => {
			await expect(namingMessages(`export const ${name} = 1;\n`)).resolves.toEqual([]);
		},
		60_000,
	);

	test.each(workspaces())(
		"%s applies the quality rules and the inline-disable ban",
		async (workspace) => {
			// The file does not need to exist: the config is resolved from its path.
			const config: unknown = await eslint.calculateConfigForFile(`${workspace}/probe.ts`);
			expect(config).toMatchObject({
				linterOptions: { noInlineConfig: true, reportUnusedDisableDirectives: ERROR },
			});
			const rules =
				typeof config === "object" && config !== null && "rules" in config ? config.rules : {};
			for (const rule of QUALITY_RULES) expect(rules, rule).toHaveProperty([rule, 0], ERROR);
			expect(JSON.stringify(rules)).toContain("then|catch|finally");
		},
	);
});
