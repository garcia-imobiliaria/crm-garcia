import { expect, test } from "vitest";

import { olxBlockedResponse, olxFeedResponse, propertyWriteResponse } from "@crm/shared";
import { checked, faker, presente, rawData } from "@crm/testing";

import { como, db, novoImovel, stack } from "../support/stack";

test("Grupo OLX: conferência privada, seleção e download bloqueado sem requisitos", async () => {
	const caminho = "/api/integracoes/grupo-olx";
	expect((await stack.anonymous().get(caminho)).status).toBe(401);
	for (const perfil of ["corretor", "marketing", "financeiro"] as const)
		expect((await como(perfil).get(caminho)).status).toBe(403);
	const segredo = `SEGREDO_OLX_TESTE_${faker.string.alpha(10)}`;
	const imovel = await novoImovel("gerente", {
		publicar_portais: true,
		titulo: "Imóvel para conferir no portal",
		dados_complementares: { observacoes_internas: segredo },
	});
	const conferencia = await como("gerente").get(caminho);
	const feed = checked(conferencia, 200, olxFeedResponse).dados;
	expect(rawData(conferencia)).not.toHaveProperty("xml");
	const selecionado = presente(
		feed.imoveis.find((item) => item.id === imovel.id),
		"imóvel selecionado",
	);
	expect(selecionado.erros.some((erro) => erro.includes("cinco fotos"))).toBe(true);
	expect(conferencia.text).not.toContain(segredo);
	checked(await como("administrador").get(`${caminho}?exportar=1`), 422, olxBlockedResponse);
	checked(
		await como("gerente").put(`/api/imoveis/${imovel.id}`, { publicar_portais: false }),
		200,
		propertyWriteResponse,
	);
	expect(
		checked(await como("gerente").get(caminho), 200, olxFeedResponse).dados.imoveis.some(
			(item) => item.id === imovel.id,
		),
	).toBe(false);

	// A exportação exige que todos os selecionados estejam prontos: tira os demais da seleção
	// (os arquivos da pilha rodam em série) e restaura no finally.
	const { rows } = await db.query<{ id: string }>("SELECT id FROM imoveis WHERE publicar_portais");
	const preferencias = rows.map((linha) => linha.id);
	try {
		await db.query("UPDATE imoveis SET publicar_portais = FALSE WHERE publicar_portais");
		const pronto = await novoImovel("gerente", {
			tipo_imovel: "casa",
			publicar_portais: true,
			numero: "100",
			area_util: 80,
			banheiros: 2,
			quartos: 2,
			finalidade: "venda_aluguel",
			valor_aluguel: 2000,
			descricao: "Imóvel com espaços amplos, iluminados, e boa localização para morar.",
			fotos: Array.from(
				{ length: 5 },
				(_, numero) => `https://fotos.example.com/olx-${String(numero)}.jpg`,
			),
		});
		const arquivo = checked(
			await como("gerente").get(`${caminho}?exportar=1`),
			200,
			olxFeedResponse,
		).dados;
		expect(arquivo.exportavel).toBe(true);
		const xml = presente(arquivo.xml, "xml");
		expect(xml).toMatch(/<TransactionType>Sale\/Rent<\/TransactionType>/);
		expect(xml).toContain(pronto.codigo_referencia);
		expect(xml).not.toContain(segredo);
	} finally {
		await db.query("UPDATE imoveis SET publicar_portais = FALSE WHERE publicar_portais");
		if (preferencias.length)
			await db.query("UPDATE imoveis SET publicar_portais = TRUE WHERE id = ANY($1::uuid[])", [
				preferencias,
			]);
	}
});
