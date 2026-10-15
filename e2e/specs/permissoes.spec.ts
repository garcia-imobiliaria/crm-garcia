import { entrar, expect, test } from "../fixtures";

test("marketing não vê cadastro, contatos nem gestão", async ({ page }) => {
	await entrar(page, "marketing");
	const menu = page.getByRole("navigation", { name: "Navegação principal" });
	await expect(menu.getByRole("link", { name: "Imóveis" })).toBeVisible();
	await expect(menu.getByRole("link", { name: "Contatos" })).toHaveCount(0);
	await expect(page.getByRole("link", { name: /Novo imóvel/ })).toHaveCount(0);
});

/** Texto do aviso mostrado na listagem a quem abriu uma página sem permissão. */
const SEM_PERMISSAO = "Você não tem permissão para acessar aquela página.";

test("rota de gestão redireciona quem não tem permissão e explica o motivo", async ({ page }) => {
	await entrar(page, "marketing");
	await page.goto("/solicitacoes-edicao");
	// Sem acesso: a página restrita não aparece e a pessoa cai na listagem de imóveis.
	await expect.poll(() => new URL(page.url()).pathname).toBe("/");
	await expect(page.getByRole("heading", { level: 1, name: "Imóveis" })).toBeVisible();
	const aviso = page.getByRole("status").filter({ hasText: SEM_PERMISSAO });
	await expect(aviso).toBeVisible();
	await aviso.getByRole("button", { name: "Fechar aviso" }).click();
	await expect(page.getByText(SEM_PERMISSAO)).toBeHidden();
});

test("o aviso de permissão some na navegação seguinte", async ({ page }) => {
	await entrar(page, "marketing");
	await page.goto("/solicitacoes-edicao");
	await expect(page.getByRole("status").filter({ hasText: SEM_PERMISSAO })).toBeVisible();
	// Recarregar não repete o aviso: ele vale só para o redirecionamento.
	await page.reload();
	await expect(page.getByRole("heading", { level: 1, name: "Imóveis" })).toBeVisible();
	await expect(page.getByText(SEM_PERMISSAO)).toBeHidden();

	await page.goto("/solicitacoes-edicao");
	await expect(page.getByRole("status").filter({ hasText: SEM_PERMISSAO })).toBeVisible();
	await page
		.getByRole("navigation", { name: "Navegação principal" })
		.getByRole("link", { name: "Imóveis" })
		.click();
	await expect(page.getByRole("heading", { level: 1, name: "Imóveis" })).toBeVisible();
	await expect(page.getByText(SEM_PERMISSAO)).toBeHidden();
});

test("administrador vê gestão e a integração com o Grupo OLX", async ({ page }) => {
	await entrar(page, "administrador");
	const menu = page.getByRole("navigation", { name: "Navegação principal" });
	await expect(menu.getByRole("link", { name: "Contatos" })).toBeVisible();
	await expect(menu.getByRole("link", { name: "Grupo OLX" })).toBeVisible();
});
