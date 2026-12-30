import { propertyCreatedResponse } from "@crm/shared";
import { buildProperty, checked, png } from "@crm/testing";

import { entrar, expect, test } from "../fixtures";

test("o Grupo OLX separa os anúncios prontos dos que ficam de fora, com o motivo", async ({
	page,
	api,
}) => {
	const gerente = await api.como("gerente");
	const marcado = checked(
		await gerente.post(
			"/api/imoveis",
			buildProperty({ tipo_imovel: "casa", finalidade: "venda", publicar_portais: true }),
		),
		201,
		propertyCreatedResponse,
	).dados;
	const naoMarcado = checked(
		await gerente.post(
			"/api/imoveis",
			buildProperty({ tipo_imovel: "casa", finalidade: "venda", publicar_portais: false }),
		),
		201,
		propertyCreatedResponse,
	).dados;

	const pronto = checked(
		await gerente.post(
			"/api/imoveis",
			buildProperty({
				tipo_imovel: "casa",
				finalidade: "venda",
				publicar_portais: true,
				titulo: "Casa pronta para o portal",
				numero: "100",
				area_util: 80,
				banheiros: 2,
				descricao: "Imóvel com espaços amplos, iluminados, e boa localização para morar.",
			}),
		),
		201,
		propertyCreatedResponse,
	).dados;
	for (const vermelho of [0, 40, 80, 120, 160]) {
		const foto = png({ width: 640, height: 480, rgb: [vermelho, 120, 160] });
		const envio = await gerente.upload(`/api/imoveis/${pronto.id}/fotos`, foto, "image/png");
		expect(envio.status).toBe(201);
	}

	await entrar(page, "gerente");
	await page.getByRole("link", { name: "Grupo OLX" }).click();
	await expect(page.getByRole("heading", { level: 1, name: "Grupo OLX" })).toBeVisible();

	await expect(page.getByText("Envio desligado")).toBeVisible();

	const fora = page.getByRole("region", { name: "Ficam de fora" });
	const cartao = fora.getByRole("article").filter({ hasText: marcado.codigo_referencia ?? "" });
	await expect(cartao.getByRole("heading", { level: 3, name: marcado.titulo ?? "" })).toBeVisible();
	await expect(
		cartao.getByText("São necessárias pelo menos cinco fotos para o portal."),
	).toBeVisible();
	await expect(cartao.getByRole("link", { name: "Corrigir imóvel" })).toHaveAttribute(
		"href",
		`/imovel/${marcado.id}/editar`,
	);

	const prontos = page.getByRole("region", { name: "Prontos para o portal" });
	await expect(
		prontos.getByRole("heading", { level: 3, name: "Casa pronta para o portal" }),
	).toBeVisible();
	await expect(fora.getByText(pronto.codigo_referencia ?? "")).toBeHidden();
	await expect(page.getByText(naoMarcado.titulo ?? "")).toBeHidden();

	// O arquivo sai com os prontos, mesmo havendo imóvel com ajuste.
	const baixando = page.waitForEvent("download");
	await page.getByRole("button", { name: "Baixar arquivo" }).click();
	expect((await baixando).suggestedFilename()).toBe("grupo-olx-vrsync.xml");
});

test("só administrador e gerente acessam o Grupo OLX", async ({ page }) => {
	await entrar(page, "corretor");
	await page.goto("/integracoes/grupo-olx");
	// Sem acesso: a página restrita não aparece e a pessoa cai na listagem de imóveis.
	await expect.poll(() => new URL(page.url()).pathname).toBe("/");
	await expect(page.getByRole("heading", { level: 1, name: "Imóveis" })).toBeVisible();
});
