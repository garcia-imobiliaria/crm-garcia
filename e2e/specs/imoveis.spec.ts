import { abrirMenuNoCelular, entrar, expect, test } from "../fixtures";

test("corretor cadastra um imóvel, abre a ficha e o encontra na listagem @smoke", async ({
	page,
}) => {
	const titulo = `Apartamento e2e ${String(Date.now())}`;
	await entrar(page, "corretor");
	await page.getByRole("link", { name: /Novo imóvel/ }).click();
	await expect(page.getByRole("heading", { name: "Novo imóvel" })).toBeVisible();

	await page.getByLabel("Logradouro e número").fill("Avenida Epitácio Pessoa, 100");
	await page.getByLabel("Cidade").fill("João Pessoa");
	await page.getByLabel("Bairro").fill("Tambaú");
	await page.getByLabel("UF", { exact: false }).fill("PB");
	await page.getByLabel("CEP").fill("58039000");
	await page.getByLabel("Título do anúncio (100)").fill(titulo);
	await page.getByLabel("Valor de venda").fill("45000000");
	await page.getByRole("button", { name: "Salvar imóvel" }).click();

	await expect(page).toHaveURL(/\/imovel\/[0-9a-f-]{36}$/);
	await expect(page.getByRole("heading", { level: 1, name: titulo })).toBeVisible();

	await abrirMenuNoCelular(page);
	await page
		.getByRole("navigation", { name: "Navegação principal" })
		.getByRole("link", { name: "Imóveis" })
		.click();
	await expect(page).toHaveURL((url) => url.pathname === "/");
	await expect(
		page
			.getByRole("region", { name: "Imóveis encontrados" })
			.getByRole("heading", { level: 2, name: titulo, exact: true }),
	).toHaveCount(1);
});
