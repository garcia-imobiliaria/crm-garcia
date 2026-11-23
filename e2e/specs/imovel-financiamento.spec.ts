import { propertyCreatedResponse, propertyDetailResponse } from "@crm/shared";
import { buildProperty, checked } from "@crm/testing";

import { entrar, expect, test } from "../fixtures";

test("financiamento persiste e atributos recolhem sem perder seleção", async ({ page, api }) => {
	const gerente = await api.como("gerente");
	const casa = checked(
		await gerente.post(
			"/api/imoveis",
			buildProperty({ dados_complementares: { aceita_financiamento: true } }),
		),
		201,
		propertyCreatedResponse,
	).dados;
	expect(
		checked(await gerente.get(`/api/imoveis/${casa.id}`), 200, propertyDetailResponse).dados
			.dados_complementares,
	).toMatchObject({ aceita_financiamento: true });
	await entrar(page, "gerente");
	await page.goto(`/imovel/${casa.id}/editar`);
	await expect(
		page.getByRole("switch", { name: "Aceita financiamento", exact: true }),
	).toBeChecked();
	for (const titulo of ["Características do imóvel", "Área Comum", "Informações gerais"]) {
		const grupo = page
			.locator("details")
			.filter({ has: page.locator("summary", { hasText: titulo }) });
		await expect(grupo).toHaveCount(1);
		await grupo.locator("summary").click();
		await expect(grupo).toHaveAttribute("open", "");
		if (titulo === "Informações gerais") {
			const mobilia = grupo.getByRole("checkbox", { name: "Mobiliado", exact: true });
			await mobilia.check();
			await grupo.locator("summary").click();
			await grupo.locator("summary").click();
			await expect(mobilia).toBeChecked();
		}
	}
	const condominio = await page
		.getByRole("textbox", { name: "Condomínio R$", exact: true })
		.boundingBox();
	const iptu = await page
		.getByRole("textbox", { name: "IPTU anual R$", exact: true })
		.boundingBox();
	expect(condominio).not.toBeNull();
	expect(iptu).not.toBeNull();
	if (!condominio || !iptu) throw new Error("Campos monetários ausentes");
	expect(condominio.y <= iptu.y).toBe(true);
	await page.screenshot({ path: "test-results/imovel-financiamento-desktop.png", fullPage: true });
});
