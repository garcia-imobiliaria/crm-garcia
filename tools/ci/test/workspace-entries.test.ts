import { delimiter, join } from "node:path";
import { pathToFileURL } from "node:url";

import { describe, expect, test } from "vitest";

const root = join(import.meta.dirname, "../../..");

/** PATH without the folder where `bun --bun` puts a `node` that is Bun itself. */
const PATH = (process.env.PATH ?? "")
	.split(delimiter)
	.filter((folder) => !folder.includes("bun-node-"))
	.join(delimiter);

// Playwright runs on Node, which takes `main` literally: an entry without its extension does not
// resolve. Bun's function on Vercel needs the opposite (api-function.test.ts).
describe("workspace packages on Node", () => {
	test.each([
		{ packageName: "@crm/shared", importer: "e2e", entry: "packages/shared/src/index.ts" },
		{ packageName: "@crm/testing", importer: "e2e", entry: "packages/testing/src/index.ts" },
		{ packageName: "@crm/database", importer: "apps/api", entry: "packages/database/src/index.ts" },
	])("$packageName resolves to its source", ({ packageName, importer, entry }) => {
		const probe = Bun.spawnSync(
			["node", "--input-type=module", "-e", `console.log(import.meta.resolve("${packageName}"))`],
			{ cwd: join(root, importer), env: { PATH } },
		);
		expect(probe.stderr.toString()).toBe("");
		expect(probe.stdout.toString().trim()).toBe(pathToFileURL(join(root, entry)).href);
	});
});
