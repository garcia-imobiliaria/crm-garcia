import { defineConfig, devices } from "@playwright/test";

import { checkoutIsolation, DEFAULT_SEED } from "@crm/testing";

/**
 * Porta do painel no ambiente de teste: 3201 no checkout principal; cada worktree de agente usa
 * a sua, para rodar em paralelo. `E2E_PORTA` substitui as duas.
 */
const PORTA =
	Number(process.env.E2E_PORTA) || checkoutIsolation(import.meta.dirname, DEFAULT_SEED).port;

export default defineConfig({
	globalSetup: "./global-setup.ts",
	testDir: "specs",
	// Os testes compartilham o mesmo schema; um worker mantém a ordem dos dados previsível.
	workers: 1,
	forbidOnly: Boolean(process.env.CI),
	reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
	use: {
		baseURL: `http://localhost:${String(PORTA)}`,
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
	webServer: {
		// Painel compilado + API + schema descartável; ver apps/api/test/support/ambiente.ts.
		command: "bun test/support/servidor-e2e.ts",
		cwd: "../apps/api",
		url: `http://localhost:${String(PORTA)}/login`,
		// O painel responde antes de o seed terminar (o seed passa por ele); os testes só começam
		// com os dados completos, senão contagens e listas variam entre execuções.
		wait: { stdout: /Ambiente de teste pronto/ },
		env: { E2E_PORTA: String(PORTA), E2E_SEED: "1" },
		reuseExistingServer: false,
		timeout: 180_000,
		gracefulShutdown: { signal: "SIGTERM", timeout: 20_000 },
		stdout: "pipe",
	},
});
