import { defineConfig, devices } from "@playwright/test";

/**
 * Workers: `E2E_WORKERS` quando definido; na CI, 2 (o runner tem 2 núcleos e cada worker roda um
 * navegador, um painel e uma API); localmente, o padrão do Playwright.
 *
 * @returns O número de workers, ou `undefined` para o padrão.
 */
function workers(): number | undefined {
	const definido = Number(process.env.E2E_WORKERS);
	if (Number.isInteger(definido) && definido > 0) return definido;
	return process.env.CI ? 2 : undefined;
}

export default defineConfig({
	testDir: "specs",
	// Cada worker sobe o próprio ambiente de teste (fixture `servidor` em fixtures.ts), na porta
	// 3201 + índice do worker. Os testes de um arquivo rodam em ordem no mesmo worker.
	workers: workers(),
	forbidOnly: Boolean(process.env.CI),
	reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
	use: {
		trace: "retain-on-failure",
		screenshot: "only-on-failure",
	},
	projects: [
		{ name: "chromium", use: { ...devices["Desktop Chrome"] } },
		// Outros navegadores e a tela de celular rodam só os fluxos essenciais (login, listagem,
		// ficha e vitrine), marcados com @smoke no título.
		{ name: "firefox", grep: /@smoke/, use: { ...devices["Desktop Firefox"] } },
		{ name: "mobile", grep: /@smoke/, use: { ...devices["Pixel 7"] } },
	],
});
