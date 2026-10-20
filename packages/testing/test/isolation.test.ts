import { describe, expect, test } from "vitest";

import { checkoutIsolation, DEFAULT_E2E_PORT } from "../src/isolation";

const seedPadrao = 20261009;

describe("checkoutIsolation", () => {
	test("the main checkout keeps the default port and seed", () => {
		expect(checkoutIsolation("/home/dev/crm-garcia", seedPadrao)).toEqual({
			worktree: null,
			port: DEFAULT_E2E_PORT,
			seed: seedPadrao,
		});
	});

	test("a worktree gets its own stable port and seed", () => {
		const raiz = "/home/dev/crm-garcia/.claude/worktrees";
		const primeira = checkoutIsolation(`${raiz}/f02-armazenamento`, seedPadrao);
		const segunda = checkoutIsolation(`${raiz}/f03-runtime`, seedPadrao);
		expect(primeira.worktree).toBe("f02-armazenamento");
		expect(checkoutIsolation(`${raiz}/f02-armazenamento/apps/api`, seedPadrao)).toEqual(primeira);
		expect(primeira.port).not.toBe(segunda.port);
		expect(primeira.seed).not.toBe(segunda.seed);
		for (const isolamento of [primeira, segunda]) {
			expect(isolamento.port).toBeGreaterThanOrEqual(3210);
			expect(isolamento.port).toBeLessThan(3300);
			expect(isolamento.seed).not.toBe(seedPadrao);
			expect(Number.isInteger(isolamento.seed) && isolamento.seed > 0).toBe(true);
		}
	});

	test("Windows paths are recognized too", () => {
		expect(
			checkoutIsolation("C:\\dev\\crm-garcia\\.claude\\worktrees\\f04-pdf\\e2e", seedPadrao)
				.worktree,
		).toBe("f04-pdf");
	});
});
