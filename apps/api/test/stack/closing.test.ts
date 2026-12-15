import { expect, test } from "vitest";

import {
	archiveListResponse,
	closingResponse,
	failureEnvelope,
	galleryResponse,
	propertyWriteResponse,
} from "@crm/shared";
import { checked, faker, item, png, presente } from "@crm/testing";

import { como, db, ficha, novoImovel } from "../support/stack";

test("fechamento: transação, valor confirmado, concorrência, sigilo e novos ciclos", async () => {
	const imovel = await novoImovel("corretor", {
		finalidade: "venda_aluguel",
		valor_aluguel: 2000,
		publicado_site: true,
		publicar_portais: true,
		area_terreno: 250,
		situacao: "pronto",
		dados_complementares: { observacoes_internas: "Não copiar" },
	});
	const caminho = `/api/imoveis/${imovel.id}/fechamento`;
	const dados = {
		modalidade: "aluguel",
		data_evento: "2026-01-20",
		valor: 1900,
		atualizado_em: imovel.atualizado_em,
	};
	const gerente = como("gerente");
	for (const perfil of ["corretor", "marketing", "financeiro"] as const)
		expect((await como(perfil).post(caminho, dados)).status).toBe(403);
	for (const invalido of [
		{ valor: 0 },
		{ valor: "1900" },
		{ data_evento: "2026-02-30" },
		{ data_evento: "2999-01-01" },
		{ modalidade: "temporada" },
		{ atualizado_em: "invalido" },
	])
		expect((await gerente.post(caminho, { ...dados, ...invalido })).status).toBe(400);
	expect(
		(await gerente.post(caminho, { ...dados, atualizado_em: "2020-01-01T00:00:00Z" })).status,
	).toBe(409);
	expect((await gerente.put(`/api/imoveis/${imovel.id}`, { status: "alugado" })).status).toBe(400);
	const respostas = await Promise.all([gerente.post(caminho, dados), gerente.post(caminho, dados)]);
	expect(respostas.map((resposta) => resposta.status).sort()).toEqual([201, 409]);
	checked(presente(respostas.find((resposta) => resposta.status === 201)), 201, closingResponse);

	const { rows: eventos } = await db.query<{ id: string; origem: string; dados: unknown }>(
		"SELECT id, origem, dados FROM arquivo_eventos WHERE imovel_id = $1",
		[imovel.id],
	);
	expect(eventos).toHaveLength(1);
	const evento = item(eventos);
	expect(evento.origem).toBe("imobiliaria");
	expect(evento.dados).toMatchObject({
		valor_aluguel: 1900,
		valor_venda: null,
		area_terreno: "250.00",
		situacao: "pronto",
	});
	expect(evento.dados).not.toHaveProperty("proprietarios");
	expect(evento.dados).not.toHaveProperty(["dados_complementares", "observacoes_internas"]);

	const salvo = await ficha("gerente", imovel.id);
	expect(salvo.status).toBe("alugado");
	expect(Number(salvo.valor_aluguel)).toBe(2000);
	expect(salvo.publicado_site).toBe(false);
	expect(salvo.publicar_portais).toBe(false);
	expect(salvo.fechamentos).toHaveLength(1);
	expect((await ficha("financeiro", imovel.id)).fechamentos).toHaveLength(0);
	expect((await ficha("corretor", imovel.id)).fechamentos).toHaveLength(1);

	checked(
		await gerente.put(`/api/imoveis/${imovel.id}`, { status: "disponivel" }),
		200,
		propertyWriteResponse,
	);
	const { atualizado_em } = await ficha("gerente", imovel.id);
	checked(
		await gerente.post(caminho, { ...dados, modalidade: "venda", valor: 240000, atualizado_em }),
		201,
		closingResponse,
	);
	const contagem = await db.query<{ n: number }>(
		"SELECT count(*)::int AS n FROM arquivo_eventos WHERE imovel_id = $1",
		[imovel.id],
	);
	expect(contagem.rows[0]?.n).toBe(2);
	const primeiro = await db.query<{ dados: unknown }>(
		"SELECT dados FROM arquivo_eventos WHERE id = $1",
		[evento.id],
	);
	expect(primeiro.rows[0]?.dados).toMatchObject({ valor_aluguel: 1900 });
});

test("comissão opcional e preço realizado têm prioridade na referência de m²", async () => {
	// A referência de m² compara imóveis do mesmo tipo e cidade; a cidade é só deste teste.
	const local = {
		tipo_imovel: "casa",
		finalidade: "venda",
		area_util: 100,
		cidade: `Cidade de referência ${faker.string.alpha({ length: 10, casing: "lower" })}`,
	} as const;
	const imovel = await novoImovel("gerente", { ...local, valor_venda: 500000 });
	const url = `/api/imoveis/${imovel.id}/fechamento`;
	const dados = {
		modalidade: "venda",
		data_evento: "2026-01-10",
		valor: 450000,
		atualizado_em: imovel.atualizado_em,
	};
	const gerente = como("gerente");
	expect((await gerente.post(url, { ...dados, comissao: -1 })).status).toBe(400);
	checked(await gerente.post(url, { ...dados, comissao: 22500 }), 201, closingResponse);
	const salvo = await ficha("gerente", imovel.id);
	expect(Number(salvo.valor_referencia_venda)).toBe(450000);
	expect(Number(item(salvo.fechamentos ?? []).comissao)).toBe(22500);
	checked(
		await gerente.put(`/api/imoveis/${imovel.id}`, { status: "disponivel" }),
		200,
		propertyWriteResponse,
	);
	const outro = await novoImovel("gerente", local);
	const comparacoes = presente((await ficha("gerente", outro.id)).comparacoes, "comparações");
	expect(Number(presente(comparacoes.venda, "comparação de venda").cidade)).toBe(4500);
});

test("o Arquivo lista o fechamento de um imóvel que tinha fotos", async () => {
	const gerente = como("gerente");
	const imovel = await novoImovel("gerente", { tipo_imovel: "casa", finalidade: "venda" });
	const [foto] = checked(
		await gerente.upload(`/api/imoveis/${imovel.id}/fotos`, png(), "image/png"),
		201,
		galleryResponse,
	).dados;
	const { atualizado_em } = await ficha("gerente", imovel.id);
	const fechamento = checked(
		await gerente.post(`/api/imoveis/${imovel.id}/fechamento`, {
			modalidade: "venda",
			data_evento: "2026-01-20",
			valor: 300000,
			atualizado_em,
		}),
		201,
		closingResponse,
	);
	// A lista inteira precisa obedecer ao contrato: um evento fora dele quebra a página do Arquivo.
	const lista = checked(
		await gerente.get("/api/arquivo?periodo=todos&limit=100"),
		200,
		archiveListResponse,
	).dados;
	const evento = presente(
		lista.find((evento) => evento.id === fechamento.evento_id),
		"evento do fechamento",
	);
	expect(evento.foto_capa).toBe(foto?.url);
});

test("fechamento: imóvel inexistente e versão antiga respondem sem campos internos", async () => {
	const imovel = await novoImovel("gerente", { finalidade: "venda" });
	const dados = {
		modalidade: "venda",
		data_evento: "2026-01-20",
		valor: 250000,
		atualizado_em: "2020-01-01T00:00:00Z",
	};
	const gerente = como("gerente");
	checked(
		await gerente.post(`/api/imoveis/${faker.string.uuid()}/fechamento`, dados),
		404,
		failureEnvelope,
	);
	const antiga = await gerente.post(`/api/imoveis/${imovel.id}/fechamento`, dados);
	checked(antiga, 409, failureEnvelope);
	expect(Object.keys(JSON.parse(antiga.text) as object).sort()).toEqual(["mensagem", "sucesso"]);
});
