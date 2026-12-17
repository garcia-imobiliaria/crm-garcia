import { propertyCreatedResponse } from "@crm/shared";
import { buildProperty, checked, faker, png, presente } from "@crm/testing";

import { expect, test } from "../fixtures";

test("vitrine pública abre sem login @smoke", async ({ page }) => {
	await page.goto("/site");
	await expect(page).toHaveURL(/\/site$/);
	await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
});

test("imóvel publicado aparece na vitrine com foto e sem dados internos", async ({ page, api }) => {
	const gerente = await api.como("gerente");
	const marca = faker.string.alpha({ length: 10, casing: "lower" });
	const rua = `Rua do Segredo ${marca}`;
	const nota = `Nota interna ${marca}`;
	const base = buildProperty({
		tipo_imovel: "casa",
		finalidade: "venda",
		cidade: `Vitrine ${marca}`,
		valor_venda: 480000,
		mostrar_valor_site: true,
	});
	const publicado = checked(
		await gerente.post("/api/imoveis", {
			...base,
			logradouro: rua,
			publicado_site: true,
			dados_complementares: { observacoes_internas: nota },
		}),
		201,
		propertyCreatedResponse,
	).dados;
	const oculto = checked(
		await gerente.post("/api/imoveis", {
			...base,
			titulo: `Oculto ${marca}`,
			publicado_site: false,
		}),
		201,
		propertyCreatedResponse,
	).dados;
	expect(
		(await gerente.upload(`/api/imoveis/${publicado.id}/fotos`, png(), "image/png")).status,
	).toBe(201);
	const titulo = presente(publicado.titulo ?? undefined, "título");

	await page.goto("/site");
	await page.getByRole("textbox", { name: "Onde você quer estar?" }).fill(`Vitrine ${marca}`);
	await page.getByRole("button", { name: /Buscar imóveis/ }).click();
	const cartao = page.getByRole("link", { name: new RegExp(titulo) });
	await expect(cartao).toBeVisible();
	await expect(cartao.getByRole("img", { name: titulo })).toBeVisible();
	await expect(page.getByRole("link", { name: new RegExp(`Oculto ${marca}`) })).toBeHidden();

	await cartao.click();
	await expect(page.getByRole("heading", { level: 1, name: titulo })).toBeVisible();
	const conteudo = (await page.content()).toLowerCase();
	expect(conteudo).not.toContain(rua.toLowerCase());
	expect(conteudo).not.toContain(nota.toLowerCase());

	await page.goto(`/site/imovel/${oculto.id}`);
	await expect(
		page.getByRole("heading", { name: "Este imóvel não está disponível na vitrine." }),
	).toBeVisible();
});

test("busca sem resultado: o contato abre o WhatsApp em outra aba", async ({ page }) => {
	await page.goto("/site?busca=nenhum-imovel-com-este-texto");
	await expect(page.getByText("Ainda não encontramos o seu próximo endereço.")).toBeVisible();
	const contato = page.getByRole("link", { name: "Conversar com a Garcia" });
	await expect(contato).toHaveAttribute("href", /^https:\/\/wa\.me\//);
	await expect(contato).toHaveAttribute("target", "_blank");
	await expect(contato).toHaveAttribute("rel", /noopener/);
});
