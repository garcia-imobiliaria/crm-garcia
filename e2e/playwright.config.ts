import { defineConfig, devices } from "@playwright/test";

import type { Project } from "@playwright/test";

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

/** Telas gravadas pelos roteiros de mídia (`bun run midia`). */
const TELAS_DE_MIDIA = {
	desktop: { width: 1280, height: 800 },
	celular: { width: 390, height: 844 },
};

/** Pausa entre as ações, para o GIF ser legível. */
const RITMO_DOS_ROTEIROS_MS = 250;

/**
 * Projetos que gravam vídeo dos roteiros de `roteiros/`. Só existem com `MIDIA=1` (definido por
 * `bun run midia`), para que `playwright test` e a CI rodem apenas as specs.
 *
 * @returns Os projetos `midia` (desktop) e `midia-celular`; nenhum fora de `bun run midia`.
 */
function projetosDeMidia(): Project[] {
	if (process.env.MIDIA !== "1") return [];
	const comum = {
		testDir: "roteiros",
		testMatch: "*.roteiro.ts",
		timeout: 120_000,
	};
	return [
		{
			...comum,
			name: "midia",
			use: {
				...devices["Desktop Chrome"],
				viewport: TELAS_DE_MIDIA.desktop,
				video: { mode: "on", size: TELAS_DE_MIDIA.desktop },
				launchOptions: { slowMo: RITMO_DOS_ROTEIROS_MS },
			},
		},
		{
			...comum,
			name: "midia-celular",
			use: {
				...devices["Pixel 7"],
				viewport: TELAS_DE_MIDIA.celular,
				deviceScaleFactor: 1,
				video: { mode: "on", size: TELAS_DE_MIDIA.celular },
				launchOptions: { slowMo: RITMO_DOS_ROTEIROS_MS },
			},
		},
	];
}

/**
 * Projetos que abrem todas as páginas devagar, em cada largura e tema, atrás de defeitos de
 * carregamento. Só existem com `E2E_NOTURNO=1` (definido pelo workflow Nightly).
 *
 * @returns Os quatro projetos; nenhum fora da rodada da noite.
 */
function projetosNoturnos(): Project[] {
	if (process.env.E2E_NOTURNO !== "1") return [];
	return Object.entries(TELAS_DE_MIDIA).flatMap(([tela, viewport]) =>
		(["dark", "light"] as const).map((colorScheme) => ({
			name: `noturno-${tela}-${colorScheme}`,
			testDir: "noturnas",
			// The public site only has the light theme.
			testIgnore: colorScheme === "dark" ? "site.spec.ts" : [],
			timeout: 240_000,
			use: { ...devices["Desktop Chrome"], viewport, colorScheme },
		})),
	);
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
		// O painel segue o modo do sistema até a pessoa escolher outro tema: com o sistema escuro, a
		// especificação de acessibilidade confere o contraste do tema escuro em todas as páginas.
		{
			name: "escuro",
			testMatch: "acessibilidade.spec.ts",
			use: { ...devices["Desktop Chrome"], colorScheme: "dark" },
		},
		...projetosDeMidia(),
		...projetosNoturnos(),
	],
});
