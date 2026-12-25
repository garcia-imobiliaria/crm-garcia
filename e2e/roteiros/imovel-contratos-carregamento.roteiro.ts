import { agreementWriteResponse, contactWriteResponse, propertyCreatedResponse } from "@crm/shared";
import { buildContact, buildProperty, checked, png } from "@crm/testing";

import { mapaLocal } from "../support/mapa-local";

import { capturar, entrar, expect, test } from "./apoio";

/** Tempo com os dados parados na API, para o carregamento aparecer na gravação. */
const ESPERA_MS = 1200;

test("imóvel e contratos: do clique até a página pronta", async ({ page, api, segurarNaApi }) => {
	const gerente = await api.como("gerente");
	const imovel = checked(
		await gerente.post(
			"/api/imoveis",
			buildProperty({
				titulo: "Apartamento em Manaíra perto do mar",
				tipo_imovel: "apartamento",
				finalidade: "aluguel",
				publicado_site: true,
			}),
		),
		201,
		propertyCreatedResponse,
	).dados;
	expect((await gerente.upload(`/api/imoveis/${imovel.id}/fotos`, png(), "image/png")).status).toBe(
		201,
	);
	const partes = [];
	for (const nome of ["Locadora de exemplo", "Inquilino de exemplo"]) {
		const { dados } = checked(
			await gerente.post("/api/contatos", buildContact({ nome })),
			201,
			contactWriteResponse,
		);
		partes.push({ contato_id: dados.id, nome, tipo_pessoa: "fisica" });
	}
	const ano = new Date().getFullYear();
	for (const titulo of ["Locação Manaíra", "Locação Tambaú", "Locação Bessa"]) {
		// Cada imóvel tem um contrato só.
		const alugado = checked(
			await gerente.post("/api/imoveis", buildProperty({ finalidade: "aluguel" })),
			201,
			propertyCreatedResponse,
		).dados;
		checked(
			await gerente.post("/api/contratos", {
				dados: {
					externo: true,
					modalidade: "locacao",
					titulo,
					imovel_id: alugado.id,
					aluguel: "2500.00",
					inicio: `${String(ano)}-01-01`,
					fim: `${String(ano + 1)}-12-31`,
					locadores: [partes[0]],
					locatarios: [partes[1]],
					com_administracao: false,
				},
			}),
			201,
			agreementWriteResponse,
		);
	}
	await mapaLocal(page, { limites: { north: 10, south: -40, east: 0, west: -80 } });
	await entrar(page, "gerente");
	await page.goto(`/?busca=${encodeURIComponent(imovel.codigo_referencia ?? "")}`);

	const pagina = await segurarNaApi(`/api/imoveis/${imovel.id}`);
	await page.getByRole("region", { name: "Imóveis encontrados" }).getByRole("link").first().click();
	await pagina.chegou();
	await page.waitForTimeout(ESPERA_MS);
	await capturar(page, "esperando o imóvel");
	await pagina.liberar();
	await expect(
		page.getByRole("heading", { level: 1, name: "Apartamento em Manaíra perto do mar" }),
	).toBeVisible();
	await capturar(page, "página do imóvel pronta");
	await page.waitForTimeout(ESPERA_MS / 2);

	await page.goto("/contratos");
	const lista = await segurarNaApi("/api/contratos");
	await page.getByRole("link", { name: /^Locação/ }).click();
	await lista.chegou();
	await page.waitForTimeout(ESPERA_MS);
	await capturar(page, "esperando os contratos");
	await lista.liberar();
	await expect(page.getByRole("complementary", { name: "Lista de contratos" })).toBeVisible();
	await capturar(page, "lista de contratos pronta");
});
