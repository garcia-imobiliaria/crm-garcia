import { expect, test } from "vitest";

import { campoDe } from "../../src/comum/registro";

test("campoDe lê campos próprios por nome e ignora os herdados", () => {
	const imovel = { titulo: "Casa", valor_venda: "250000.00", vazio: null };
	expect(campoDe(imovel, "titulo")).toBe("Casa");
	expect(campoDe(imovel, "valor_venda")).toBe("250000.00");
	expect(campoDe(imovel, "vazio")).toBeNull();
	expect(campoDe(imovel, "inexistente")).toBeUndefined();
	expect(campoDe(imovel, "toString")).toBeUndefined();
	expect(campoDe(null, "titulo")).toBeUndefined();
	expect(campoDe(undefined, "titulo")).toBeUndefined();
});
