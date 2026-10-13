import { afterAll, expect, test, vi } from "vitest";
import pool from "../src/db/pool";
import { mapearImovel, traduzirSituacao } from "../scripts/imobzi/importar-imoveis";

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
