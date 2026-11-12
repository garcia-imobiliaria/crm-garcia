import { expect, test } from "vitest";

import {
	archiveDetailResponse,
	archiveListResponse,
	archiveWriteResponse,
	closingResponse,
	contactWriteResponse,
	createdIdResponse,
	failureEnvelope,
	propertyWriteResponse,
} from "@crm/shared";
import { buildProperty, checked, faker, item } from "@crm/testing";

import { como, db, ficha, novoImovel } from "../support/stack";

test("Arquivo aceita endereço reduzido, cria eventos independentes e mantém imóvel atual", async () => {
	const imovel = await novoImovel("corretor");
	// Bairro só deste teste: as consultas abaixo contam apenas os eventos criados aqui.
	const bairro = `Centro ${faker.string.alpha({ length: 10, casing: "lower" })}`;
	const dados = {
		tipo_imovel: "terreno",
		finalidade: "venda",
		bairro,
		cidade: "João Pessoa",
		estado: "PB",
		area_total: 100,
		valor_venda: 100000,
	};
	const entrada = { dados, data_evento: "2016-06-20", origem: "externo", imovel_id: imovel.id };
	const corretor = como("corretor");
	const primeiro = checked(
		await corretor.post("/api/arquivo", entrada),
		201,
		archiveWriteResponse,
	).dados;
	const segundo = checked(
		await corretor.post("/api/arquivo", { ...entrada, data_evento: "2026-06-20" }),
		201,
		archiveWriteResponse,
	).dados;
	expect(primeiro.id).not.toBe(segundo.id);
	expect((await ficha("corretor", imovel.id)).status).toBe("disponivel");
	expect(
		(await corretor.post("/api/arquivo", { ...entrada, data_evento: "2026-02-30" })).status,
	).toBe(400);
	const terceiro = checked(
		await como("gerente").post("/api/arquivo", entrada),
		201,
		archiveWriteResponse,
	).dados;
	expect((await corretor.get(`/api/arquivo/${terceiro.id}`)).status).toBe(404);

	const doBairro = `bairro=${encodeURIComponent(bairro)}`;
	const listar = async (query: string) =>
		checked(await corretor.get(`/api/arquivo?${doBairro}&${query}`), 200, archiveListResponse);
	const historico = (await listar("periodo=todos")).dados.map((evento) => evento.id);
	expect(historico).toContain(primeiro.id);
	expect(historico).not.toContain(terceiro.id);
	expect((await listar("")).dados.map((evento) => evento.id)).not.toContain(primeiro.id);
	const anual = await listar(
		"periodo=personalizado&data_inicio=2016-01-01&data_fim=2016-12-31&limit=1",
	);
	expect(item(anual.dados).id).toBe(primeiro.id);
	expect(item(anual.dados).cidade).toBe("João Pessoa");
	expect(anual.page).toBe(1);
	expect(
		(
			await corretor.get(
				"/api/arquivo?periodo=personalizado&data_inicio=2026-02-30&data_fim=2026-12-31",
			)
		).status,
	).toBe(400);
	expect((await listar("periodo=todos&localizacao=com")).total).toBe(0);
});

test("Arquivo: snapshot bloqueado e reabertura preserva o histórico", async () => {
	const titulo = "Registro histórico preservado";
	const dono = checked(
		await como("gerente").post("/api/contatos", { nome: "Dono do histórico" }),
		201,
		contactWriteResponse,
	).dados.id;
	const proprietarios = [{ id: dono, percentual: 100 }];
	const entrada = {
		dados: buildProperty({
			tipo_imovel: "casa",
			finalidade: "venda",
			titulo,
			numero: "42",
			area_util: 70,
			area_terreno: 480,
			situacao: "lancamento",
			proprietarios,
			caracteristicas: ["cozinha"],
		}),
		data_evento: "2025-01-10",
		origem: "externo",
	};
	const gerente = como("gerente");
	const registrado = checked(
		await gerente.post("/api/arquivo", entrada),
		201,
		archiveWriteResponse,
	).dados;
	const evento = `/api/arquivo/${registrado.id}`;
	expect((await gerente.put(evento, entrada)).status).toBe(409);
	expect((await como("corretor").post(`${evento}/reabrir`, { dados: entrada.dados })).status).toBe(
		404,
	);
	const reaberto = checked(
		await gerente.post(`${evento}/reabrir`, {
			dados: { ...entrada.dados, titulo: "Novo cadastro editável" },
		}),
		200,
		createdIdResponse,
	).dados;
	const salvo = await ficha("gerente", reaberto.id);
	expect(salvo.status).toBe("disponivel");
	expect(salvo.publicar_portais).toBe(false);
	expect(salvo.area_terreno).toBe("480.00");
	expect(salvo.situacao).toBe("lancamento");
	expect(
		salvo.proprietarios?.map((proprietario) => [proprietario.id, Number(proprietario.percentual)]),
	).toEqual([[dono, 100]]);
	const original = checked(await gerente.get(evento), 200, archiveDetailResponse).dados;
	expect(original.dados.titulo).toBe(titulo);
	expect(original.dados.area_terreno).toBe(480);
	expect(original.dados.situacao).toBe("lancamento");
	expect(original.dados.proprietarios).toEqual(proprietarios);
	expect(original.reaberto_imovel_id).toBe(salvo.id);
	expect(item(original.dados.caracteristicas_detalhes ?? []).nome).toBe("Cozinha");
	expect((await gerente.post(`${evento}/reabrir`, { dados: entrada.dados })).status).toBe(409);
	expect(
		checked(await gerente.post(`${evento}/reabrir`, {}), 200, createdIdResponse).dados.id,
	).toBe(salvo.id);
	await expect(
		db.query("UPDATE arquivo_eventos SET dados = '{}' WHERE id = $1", [registrado.id]),
	).rejects.toMatchObject({ code: "23514" });
	checked(
		await gerente.put(`/api/imoveis/${salvo.id}`, { titulo: "Título editado normalmente" }),
		200,
		propertyWriteResponse,
	);
	expect(checked(await gerente.get(evento), 200, archiveDetailResponse).dados.dados.titulo).toBe(
		titulo,
	);
	expect((await gerente.put(`/api/imoveis/${salvo.id}`, { titulo: "x".repeat(101) })).status).toBe(
		400,
	);
});

test("reabertura: registro inexistente e dados inválidos respondem sem campos internos", async () => {
	const gerente = como("gerente");
	const registrado = checked(
		await gerente.post("/api/arquivo", {
			dados: buildProperty({ tipo_imovel: "casa", finalidade: "venda", numero: "7" }),
			data_evento: "2025-02-10",
			origem: "externo",
		}),
		201,
		archiveWriteResponse,
	).dados;
	const inexistente = await gerente.post(`/api/arquivo/${faker.string.uuid()}/reabrir`, {});
	checked(inexistente, 404, failureEnvelope);
	expect(Object.keys(JSON.parse(inexistente.text) as object).sort()).toEqual([
		"mensagem",
		"sucesso",
	]);
	const invalido = await gerente.post(`/api/arquivo/${registrado.id}/reabrir`, {
		dados: { tipo_imovel: "casa" },
	});
	const corpo = checked(invalido, 400, failureEnvelope);
	expect(corpo.erros?.length).toBeGreaterThan(0);
	expect(corpo.mensagem).toBe(corpo.erros?.join(" "));
	expect(Object.keys(JSON.parse(invalido.text) as object).sort()).toEqual([
		"erros",
		"mensagem",
		"sucesso",
	]);
});

test("Arquivo: validação responde a lista e a mensagem; edição e registro alheio não vazam", async () => {
	const corretor = como("corretor");
	const invalido = await corretor.post("/api/arquivo", {
		dados: { tipo_imovel: "casa" },
		data_evento: "2026-02-30",
		origem: "boato",
	});
	const corpo = checked(invalido, 400, failureEnvelope);
	expect(corpo.erros).toEqual(
		expect.arrayContaining(["Informe uma data válida do evento.", "Informe a origem do evento."]),
	);
	expect(corpo.mensagem).toBe(corpo.erros?.join(" "));
	const filtro = checked(await corretor.get("/api/arquivo?periodo=semana"), 400, failureEnvelope);
	expect(filtro.erros).toContain("Período inválido.");
	checked(await corretor.get(`/api/arquivo/${faker.string.uuid()}`), 404, failureEnvelope);
	checked(await corretor.put(`/api/arquivo/${faker.string.uuid()}`, {}), 404, failureEnvelope);
	const oculto = await novoImovel("gerente", { visivel_corretores: false });
	checked(
		await corretor.post("/api/arquivo", {
			dados: buildProperty({ tipo_imovel: "casa", finalidade: "venda", numero: "1" }),
			data_evento: "2025-03-10",
			origem: "externo",
			imovel_id: oculto.id,
		}),
		404,
		failureEnvelope,
	);
});

test("reabertura: só o fechamento mais recente devolve o imóvel ao estoque", async () => {
	const gerente = como("gerente");
	const imovel = await novoImovel("gerente", { finalidade: "aluguel", valor_aluguel: 2000 });
	const fechar = async (data_evento: string) =>
		checked(
			await gerente.post(`/api/imoveis/${imovel.id}/fechamento`, {
				modalidade: "aluguel",
				data_evento,
				valor: 1900,
				atualizado_em: (await ficha("gerente", imovel.id)).atualizado_em,
			}),
			201,
			closingResponse,
		).evento_id;
	const reabrir = (evento: string) => gerente.post(`/api/arquivo/${evento}/reabrir`, {});

	const antigo = await fechar("2025-03-10");
	checked(await reabrir(antigo), 200, createdIdResponse);
	expect((await ficha("gerente", imovel.id)).status).toBe("disponivel");
	const atual = await fechar("2026-03-10");

	const bloqueado = await reabrir(antigo);
	expect(checked(bloqueado, 409, failureEnvelope).mensagem).toBe(
		"Um fechamento mais recente encerrou este imóvel. Reabra pelo registro dele no Arquivo.",
	);
	expect((await ficha("gerente", imovel.id)).status).toBe("alugado");

	expect(checked(await reabrir(atual), 200, createdIdResponse).dados.id).toBe(imovel.id);
	expect((await ficha("gerente", imovel.id)).status).toBe("disponivel");
});
