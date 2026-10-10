import { defineConfig } from "vitest/config";

// Executado com `bun --bun vitest`: o código usa APIs do Bun (Bun.password) e o
// Bun carrega o .env desta pasta. Sob Node, `Bun` não existe.
export default defineConfig({
	test: {
		projects: [
			{
				test: {
					name: "unit",
					include: ["test/*.test.ts"],
				},
			},
			{
				// PostgreSQL configurado no .env; cada arquivo cria e remove seu próprio schema.
				test: {
					name: "integration",
					include: ["test/integration/**/*.test.ts"],
					testTimeout: 30_000,
					hookTimeout: 120_000,
				},
			},
			{
				// Painel compilado + API + PostgreSQL + Mailpit, só por HTTP em `/api/*`, como o painel faz.
				test: {
					name: "stack",
					include: ["test/stack/**/*.test.ts"],
					globalSetup: ["test/support/global-stack.ts"],
					// Uma pilha e um banco para todos: alguns testes alteram estado global (catálogo,
					// portais), então os arquivos rodam um após o outro num único processo.
					poolOptions: { forks: { singleFork: true } },
					testTimeout: 30_000,
					hookTimeout: 240_000,
				},
			},
			{
				// Painel compilado (`bun run build`) + API + PostgreSQL, por HTTP.
				test: {
					name: "smoke",
					include: ["test/smoke/**/*.test.ts"],
					testTimeout: 180_000,
					hookTimeout: 240_000,
				},
			},
		],
	},
});
