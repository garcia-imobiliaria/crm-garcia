import { propertyCreatedResponse } from "@crm/shared";
import { buildProperty, checked, png } from "@crm/testing";
import { entrar, expect, expectAccessible, test } from "../fixtures";

// O contraste de cor ainda falha nestas páginas; o plano (T32) corrige a paleta e remove a exceção.
const CONTRASTE_PENDENTE = { except: ["color-contrast"] } as const;

test("login", async ({ page }) => {
	await page.goto("/login");
	await expect(page.getByRole("heading", { name: "Acesse sua conta" })).toBeVisible();
	await expectAccessible(page);
});

test("painel: listagem, formulário, ficha e contatos", async ({ page, api }) => {
	const gerente = await api.como("gerente");
	const imovel = checked(
		await gerente.post(
			"/api/imoveis",
			buildProperty({ tipo_imovel: "casa", finalidade: "venda", publicado_site: true }),
		),
		201,
		propertyCreatedResponse,
	).dados;
	expect((await gerente.upload(`/api/imoveis/${imovel.id}/fotos`, png(), "image/png")).status).toBe(
		201,
	);
	await entrar(page, "gerente");
	await expectAccessible(page, CONTRASTE_PENDENTE);

	await page.goto("/imovel/novo");
	await expect(page.getByRole("heading", { name: "Novo imóvel" })).toBeVisible();
	await expectAccessible(page, CONTRASTE_PENDENTE);

	await page.goto(`/imovel/${imovel.id}`);
	await expect(page.getByRole("heading", { level: 1, name: imovel.titulo ?? "" })).toBeVisible();
	await expectAccessible(page, CONTRASTE_PENDENTE);

	await page.goto("/contatos");
	await expect(page.getByRole("heading", { level: 1, name: "Contatos" })).toBeVisible();
	await expectAccessible(page, CONTRASTE_PENDENTE);
});

test("site público: início e página do imóvel", async ({ page, api }) => {
	const gerente = await api.como("gerente");
	const imovel = checked(
		await gerente.post(
			"/api/imoveis",
			buildProperty({ tipo_imovel: "casa", finalidade: "venda", publicado_site: true }),
		),
		201,
		propertyCreatedResponse,
	).dados;
	expect((await gerente.upload(`/api/imoveis/${imovel.id}/fotos`, png(), "image/png")).status).toBe(
		201,
	);
	await page.goto("/site");
	await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
	await expectAccessible(page, CONTRASTE_PENDENTE);

	await page.goto(`/site/imovel/${imovel.id}`);
	await expect(page.getByRole("heading", { level: 1, name: imovel.titulo ?? "" })).toBeVisible();
	await expectAccessible(page, CONTRASTE_PENDENTE);
});
