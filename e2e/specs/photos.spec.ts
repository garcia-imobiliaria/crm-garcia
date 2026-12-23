import { propertyCreatedResponse, propertyDetailResponse } from "@crm/shared";
import { buildProperty, checked, png, presente } from "@crm/testing";

import { entrar, expect, test } from "../fixtures";

test("corretor envia, titula, reordena, define a capa e exclui fotos", async ({ page, api }) => {
	const corretor = await api.como("corretor");
	const imovel = checked(
		await corretor.post(
			"/api/imoveis",
			buildProperty({ tipo_imovel: "casa", finalidade: "venda" }),
		),
		201,
		propertyCreatedResponse,
	).dados;
	const fotos = async () =>
		checked(await corretor.get(`/api/imoveis/${imovel.id}`), 200, propertyDetailResponse).dados
			.fotos;

	await entrar(page, "corretor");
	await page.goto(`/imovel/${imovel.id}/midia`);
	await expect(page.getByRole("heading", { name: "Fotos do imóvel (0)" })).toBeVisible();

	// Envio de duas imagens geradas, de cores diferentes.
	await page.getByLabel("Selecionar fotos").setInputFiles([
		{
			name: "vermelha.png",
			mimeType: "image/png",
			buffer: Buffer.from(png({ rgb: [200, 40, 40] })),
		},
		{ name: "azul.png", mimeType: "image/png", buffer: Buffer.from(png({ rgb: [40, 40, 200] })) },
	]);
	await expect(page.getByRole("heading", { name: "Fotos do imóvel (2)" })).toBeVisible();
	await expect(page.getByRole("img", { name: /foto 2$/ })).toBeVisible();
	const [primeira, segunda] = await fotos();
	expect(presente(primeira).is_capa).toBe(true);

	// Título da primeira foto.
	const titulo = page.getByRole("textbox", { name: "Título da foto" }).first();
	await titulo.fill("Sala de estar");
	await titulo.blur();
	await expect.poll(async () => (await fotos())[0]?.titulo).toBe("Sala de estar");

	// Reordenação pela posição: a segunda foto passa a primeira.
	await page.getByRole("spinbutton", { name: "Posição da foto 2" }).fill("1");
	await page.getByRole("spinbutton", { name: "Posição da foto 2" }).blur();
	await expect.poll(async () => (await fotos())[0]?.id).toBe(presente(segunda).id);
	// A API muda antes de o painel atualizar; espera a nova ordem aparecer na tela.
	await expect(
		page.getByRole("article").nth(1).getByRole("img", { name: "Sala de estar" }),
	).toBeVisible();

	// A segunda da lista (a primeira enviada) vira a capa por escolha do usuário.
	await page.getByRole("article").nth(1).getByRole("button", { name: "Definir capa" }).click();
	await expect
		.poll(async () => (await fotos()).find((foto) => foto.is_capa)?.id)
		.toBe(presente(primeira).id);

	// Exclusão de uma foto.
	await page.getByRole("article").first().getByRole("button", { name: "Excluir" }).click();
	await expect(page.getByRole("alert").filter({ hasText: "Excluir 1 foto(s)?" })).toBeVisible();
	await page.getByRole("button", { name: "Confirmar exclusão" }).click();
	await expect(page.getByRole("heading", { name: "Fotos do imóvel (1)" })).toBeVisible();
	expect(await fotos()).toHaveLength(1);
});

for (const [caso, resposta, motivo] of [
	[
		"a mensagem do servidor",
		{
			status: 507,
			contentType: "application/json",
			body: JSON.stringify({ sucesso: false, mensagem: "O armazenamento de arquivos está cheio." }),
		},
		"O armazenamento de arquivos está cheio.",
	],
	[
		"o código, quando a resposta não é do CRM",
		{ status: 413, contentType: "text/html", body: "<html>Request Entity Too Large</html>" },
		"o servidor respondeu 413",
	],
] as const) {
	test(`um envio recusado mostra ${caso}`, async ({ page, api }) => {
		const corretor = await api.como("corretor");
		const imovel = checked(
			await corretor.post("/api/imoveis", buildProperty({ tipo_imovel: "casa" })),
			201,
			propertyCreatedResponse,
		).dados;
		// O servidor de produção recusa o envio (disco cheio, proxy na frente).
		await page.route(`**/api/imoveis/${imovel.id}/fotos`, (rota) =>
			rota.request().method() === "POST" ? rota.fulfill(resposta) : rota.continue(),
		);
		await entrar(page, "corretor");
		await page.goto(`/imovel/${imovel.id}/midia`);
		await page
			.getByLabel("Selecionar fotos")
			.setInputFiles([{ name: "foto.png", mimeType: "image/png", buffer: Buffer.from(png()) }]);
		const alerta = page.getByRole("alert").filter({ hasText: "fotos confirmadas" });
		await expect(alerta).toContainText("0 de 1 fotos confirmadas");
		await expect(alerta).toContainText(motivo);
	});
}
