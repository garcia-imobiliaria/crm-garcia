import { test as base, expect, type Page } from "@playwright/test";
import { emailTeste, SENHA_TESTE } from "../apps/api/test/support/contas";

/** Hosts servidos pelo ambiente de teste; o resto da rede é bloqueado. */
const HOSTS_LOCAIS = new Set(["localhost", "127.0.0.1"]);

/**
 * `test` do Playwright com a rede externa bloqueada em todas as páginas: mapas, CEP e
 * fontes de terceiros não podem tornar o resultado dependente da internet.
 */
export const test = base.extend<{ redeLocal: undefined }>({
	redeLocal: [
		async ({ page }, use) => {
			await page.route("**/*", (rota) =>
				HOSTS_LOCAIS.has(new URL(rota.request().url()).hostname) ? rota.continue() : rota.abort(),
			);
			await use(undefined);
		},
		{ auto: true },
	],
});

export { expect };

/**
 * Entra no painel com a conta de teste do perfil e espera a listagem de imóveis.
 *
 * @param page - Página do teste.
 * @param perfil - Perfil da conta semeada, como `corretor`.
 */
export async function entrar(page: Page, perfil: string): Promise<void> {
	await page.goto("/login");
	await page.getByPlaceholder("E-mail").fill(emailTeste(perfil));
	await page.getByLabel("Senha", { exact: true }).fill(SENHA_TESTE);
	await page.getByRole("button", { name: "ENTRAR" }).click();
	await expect(page.getByRole("heading", { level: 1, name: "Imóveis" })).toBeVisible();
}
