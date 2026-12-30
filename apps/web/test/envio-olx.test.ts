import { expect, test } from "vitest";

import { situacaoDoEnvio } from "../lib/envio-olx";

const leitura = (anuncios: number) => ({ lido_em: "2027-01-05T17:05:00.000Z", anuncios });

test("desligado: nada vai para os portais", () => {
	expect(situacaoDoEnvio(false, null)).toEqual({
		titulo: "Envio desligado",
		detalhe: "Nada vai para os portais. Esta página mostra o que iria com o envio ligado.",
	});
});

test("ligado, antes da primeira leitura", () => {
	expect(situacaoDoEnvio(true, null)).toEqual({
		titulo: "Envio ligado",
		detalhe: "O portal ainda não leu os anúncios.",
	});
});

test.each([
	[1, "O portal leu 1 anúncio em 05/01/2027, às 14:05."],
	[12, "O portal leu 12 anúncios em 05/01/2027, às 14:05."],
	[0, "Em 05/01/2027, às 14:05, o portal tentou ler e não havia anúncio pronto."],
])("ligado, com %i anúncio(s) na última leitura", (anuncios, detalhe) => {
	expect(situacaoDoEnvio(true, leitura(anuncios)).detalhe).toBe(detalhe);
});
