import { propertyCreatedResponse } from "@crm/shared";
import { buildProperty, checked, png } from "@crm/testing";

import { capturar, entrar, expect, test } from "./apoio";

test("Grupo OLX: quem vai para o portal e quem fica de fora", async ({ page, api }) => {
	const gerente = await api.como("gerente");
	const cadastrar = async (titulo: string, fotos: number) => {
		const { dados } = checked(
			await gerente.post(
				"/api/imoveis",
				buildProperty({
					tipo_imovel: "casa",
					finalidade: "venda",
					publicar_portais: true,
					titulo,
					numero: "100",
					cidade: "João Pessoa",
					bairro: "Bessa",
					area_util: 120,
					banheiros: 2,
					descricao: "Casa com quintal, ambientes bem iluminados e boa localização para morar.",
				}),
			),
			201,
			propertyCreatedResponse,
		);
		for (let numero = 0; numero < fotos; numero += 1) {
			const foto = png({ width: 1200, height: 800, rgb: [60 + numero * 30, 140, 160] });
			const envio = await gerente.upload(`/api/imoveis/${dados.id}/fotos`, foto, "image/png");
			expect(envio.status).toBe(201);
		}
	};
	await cadastrar("Casa com quintal no Bessa", 5);
	await cadastrar("Casa com varanda no Bessa", 5);
	await cadastrar("Casa de esquina no Bessa", 2);

	await entrar(page, "gerente");
	await page.goto("/integracoes/grupo-olx");
	await expect(page.getByRole("heading", { level: 1, name: "Grupo OLX" })).toBeVisible();
	await page.waitForTimeout(600);
	await capturar(page, "topo");
	await page.getByRole("heading", { name: "Casa de esquina no Bessa" }).evaluate((alvo) => {
		alvo.scrollIntoView({ block: "center" });
	});
	await page.waitForTimeout(600);
	await capturar(page, "de fora");
	await page.getByRole("heading", { name: "Casa com varanda no Bessa" }).evaluate((alvo) => {
		alvo.scrollIntoView({ block: "center" });
	});
	await page.waitForTimeout(600);
	await capturar(page, "prontos");
});
