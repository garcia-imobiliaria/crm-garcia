import { configDefaults, defineConfig } from "vitest/config";

// Cada projeto roda em separado (`--project`).
export default defineConfig({
	test: {
		projects: [
			{
				// Sem banco: regras puras e a matriz de perfis.
				test: {
					name: "domain",
					include: ["test/**/*.test.ts"],
					exclude: [...configDefaults.exclude, "test/integration/**"],
				},
			},
			{
				// Operações do domínio pela própria interface, cada arquivo sobre um banco descartável
				// (`test/apoio/banco.ts`) no PostgreSQL do ambiente (`bun run db:up`).
				test: {
					name: "domain-integration",
					include: ["test/integration/**/*.test.ts"],
					testTimeout: 30_000,
					hookTimeout: 120_000,
				},
			},
		],
	},
});
