import { afterAll, expect, test, vi } from "vitest";

import pool from "@crm/domain/src/comum/pool";

import { gravarImovel, mapearImovel, traduzirSituacao } from "../scripts/imobzi/importar-imoveis";

afterAll(() => pool.end());

test("situação do Imobzi vira um dos valores aceitos pela coluna, ou nulo com aviso", () => {
	const aviso = vi.spyOn(console, "warn").mockImplementation(() => undefined);
	for (const [original, esperado] of [
		["pronto", "pronto"],
		["Pronto", "pronto"],
		["em_construcao", "em_construcao"],
		["Em construção", "em_construcao"],
		["lançamento", "lancamento"],
		["LANCAMENTO", "lancamento"],
		// Valores antigos do campo `etapa` do CRM.
		["projeto", "lancamento"],
		["construcao", "em_construcao"],
	] as const)
		expect(traduzirSituacao(original), original).toBe(esperado);
	expect(aviso).not.toHaveBeenCalled();
	for (const vazio of [undefined, "", "  "]) expect(traduzirSituacao(vazio)).toBeNull();
	expect(aviso).not.toHaveBeenCalled();
	expect(traduzirSituacao("na planta")).toBeNull();
	expect(aviso).toHaveBeenCalledOnce();
	aviso.mockRestore();
});

test("o imóvel importado leva área do terreno e situação às colunas, sem dados complementares", () => {
	const imovel = mapearImovel({ db_id: 7, lot_area: 360.5, property_situation: "Em construção" });
	expect(imovel.area_terreno).toBe(360.5);
	expect(imovel.situacao).toBe("em_construcao");
	expect(imovel).not.toHaveProperty("dados_complementares");
});

test("importação descarta coordenadas ausentes ou fora do globo", () => {
	for (const [latitude, longitude] of [
		[95, -34.8],
		[-7.1, 181],
		[Number.NaN, -34.8],
		[undefined, -34.8],
	] as const) {
		const dados = mapearImovel({ db_id: 7, latitude, longitude });
		expect(dados).not.toHaveProperty("latitude");
		expect(dados).not.toHaveProperty("longitude");
	}
});

test("importação preserva coordenadas e as características ativas de cada grupo", async () => {
	const dados = mapearImovel({ db_id: 7, latitude: -7.1, longitude: -34.8 });
	expect(dados).toMatchObject({ latitude: -7.1, longitude: -34.8 });
	const query = vi
		.fn()
		.mockResolvedValue({ rows: [{ id: "00000000-0000-4000-8000-000000000001" }] });
	await gravarImovel({ query }, dados, {
		features: {
			Imóvel: [
				{ name: "Cozinha", active: true },
				{ name: "Piscina", active: false },
			],
			Condomínio: [{ name: "Academia", active: true }],
		},
	});
	expect(
		query.mock.calls.some(([sql]) => String(sql).includes("INSERT INTO imovel_caracteristicas")),
	).toBe(true);
	expect(JSON.stringify(query.mock.calls)).toContain("Cozinha");
	expect(JSON.stringify(query.mock.calls)).toContain("Academia");
	expect(JSON.stringify(query.mock.calls)).not.toContain("Piscina");
});
