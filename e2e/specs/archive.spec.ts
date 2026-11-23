import { archiveWriteResponse, propertyCreatedResponse } from "@crm/shared";
import { buildArchiveEvent, buildProperty, checked, faker } from "@crm/testing";

import { entrar, expect, test } from "../fixtures";

test("gerente registra um negócio antigo no Arquivo e o encontra na listagem", async ({ page }) => {
	const bairro = `Bairro ${faker.string.alpha({ length: 8, casing: "lower" })}`;
	await entrar(page, "gerente");
	await page.goto("/imovel/novo?tipo=arquivo");
	await page.getByLabel("Data do evento").fill("2019-03-15");
	await page.getByLabel("Origem").selectOption({ index: 0 });
	await page.getByLabel("Cidade").fill("João Pessoa");
	await page.getByLabel("Bairro").fill(bairro);
	await page.getByRole("textbox", { name: "UF" }).fill("PB");
	await page.getByLabel("Valor de venda").fill("25000000");
	await page.getByRole("button", { name: "Salvar no Arquivo" }).click();
	// A listagem reescreve a query da URL; o que importa é o caminho.
	await expect.poll(() => new URL(page.url()).pathname).toBe("/arquivo");

	await page.goto(`/arquivo?periodo=todos&bairro=${encodeURIComponent(bairro)}`);
	// O cartão abre o histórico do local; a ficha do negócio fica no link do histórico.
	await page.getByText(bairro).first().click();
	const historico = page.getByRole("complementary", { name: "Histórico do local" });
	await historico.getByRole("link", { name: "Ver ficha do negócio", exact: true }).first().click();
	await expect(page.getByText(/Registro histórico protegido/)).toBeVisible();
});

test("um registro do Arquivo sem imóvel vira um novo cadastro editável", async ({ page, api }) => {
	const gerente = await api.como("gerente");
	const registro = checked(
		await gerente.post("/api/arquivo", buildArchiveEvent()),
		201,
		archiveWriteResponse,
	).dados;
	await entrar(page, "gerente");
	await page.goto(`/arquivo/${registro.id}`);
	await expect(page.getByText(/Registro histórico protegido/)).toBeVisible();
	await page.getByRole("link", { name: "Criar imóvel a partir deste registro" }).click();
	await expect(page.getByRole("heading", { name: "Novo imóvel" })).toBeVisible();
	await page.getByRole("button", { name: "Salvar imóvel" }).click();
	await expect(page).toHaveURL(/\/imovel\/[0-9a-f-]{36}$/);
});

test("reabrir um registro ligado a um imóvel leva à ficha do imóvel", async ({ page, api }) => {
	const gerente = await api.como("gerente");
	const imovel = checked(
		await gerente.post("/api/imoveis", buildProperty({ tipo_imovel: "casa", finalidade: "venda" })),
		201,
		propertyCreatedResponse,
	).dados;
	const registro = checked(
		await gerente.post("/api/arquivo", buildArchiveEvent({ imovel_id: imovel.id })),
		201,
		archiveWriteResponse,
	).dados;
	await entrar(page, "gerente");
	await page.goto(`/arquivo/${registro.id}`);
	await page.getByRole("button", { name: "Reabrir cadastro do imóvel" }).click();
	await expect(page).toHaveURL(/\/imovel\/[0-9a-f-]{36}$/);
	await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
});
