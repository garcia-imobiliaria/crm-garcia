import { expect, test } from "vitest";

import { contactWriteResponse, failureEnvelope, listaPins, vendaAreaResposta } from "@crm/shared";
import { checked, item } from "@crm/testing";

import { como, db, ficha, idDe, novoImovel } from "../support/stack";

test("salva vínculos junto da ficha e rejeita distância sem gravar parcialmente", async () => {
	const dono = como("corretor"),
		casa = await novoImovel("corretor");
	await db.query("UPDATE imoveis SET latitude=-7.0002,longitude=-34.9998 WHERE id=$1", [casa.id]);
	const area = {
		id: crypto.randomUUID(),
		versao: 0,
		nome: "Vínculos atômicos",
		cor: "#ff0000",
		pasta: "",
		opacidade: 100,
		compartilhada: false,
		pontos: [
			[-35, -7],
			[-34.999, -7],
			[-35, -7.001],
		],
		imoveis: [casa.id],
	};
	expect((await dono.post("/api/mapeamento", area)).status).toBe(200);
	const links = `/api/mapeamento/${area.id}/imoveis`;
	expect((await dono.get(links)).json).toMatchObject({
		dados: expect.arrayContaining([expect.objectContaining({ id: casa.id, vinculado: true })]),
	});
	await db.query("UPDATE imoveis SET latitude=-8 WHERE id=$1", [casa.id]);
	expect(
		(await dono.post("/api/mapeamento", { ...area, versao: 1, nome: "Não gravar" })).status,
	).toBe(400);
	expect(JSON.stringify((await dono.get("/api/mapeamento")).json)).not.toContain("Não gravar");
	expect((await dono.post("/api/mapeamento", { ...area, versao: 1, imoveis: [] })).status).toBe(
		200,
	);
	expect((await dono.get(links)).json).toMatchObject({
		dados: expect.arrayContaining([expect.objectContaining({ id: casa.id, vinculado: false })]),
	});
	const conflitos = await Promise.all([
		dono.post("/api/mapeamento", { ...area, versao: 2, imoveis: [], nome: "Primeira" }),
		dono.post("/api/mapeamento", { ...area, versao: 2, imoveis: [], nome: "Segunda" }),
	]);
	expect(conflitos.map((item) => item.status).sort()).toEqual([200, 409]);
});

test("protege áreas privadas, conserva vínculos e não duplica versões idênticas", async () => {
	const dono = como("corretor"),
		gerente = como("gerente"),
		admin = como("administrador");
	const area = {
		id: crypto.randomUUID(),
		versao: 0,
		nome: "Terreno de teste",
		cor: "#287244",
		pasta: "Casas",
		opacidade: 35,
		compartilhada: false,
		pontos: [
			[-35, -7],
			[-35.01, -7],
			[-35, -7.01],
		],
	};
	const rota = "/api/mapeamento",
		links = `${rota}/${area.id}/imoveis`;
	expect((await dono.post(rota, area)).status).toBe(200);
	expect(JSON.stringify((await gerente.get(rota)).json)).not.toContain(area.id);
	expect(JSON.stringify((await admin.get(rota)).json)).toContain(area.id);
	expect((await como("marketing").get(rota)).status).toBe(403);
	expect((await como("financeiro").get(rota)).status).toBe(403);
	const casa = await novoImovel("corretor");
	await db.query("UPDATE imoveis SET latitude=-7.0002,longitude=-35.0002 WHERE id=$1", [casa.id]);
	expect((await dono.put(links, { imovel: casa.id, incluir: true })).status).toBe(204);
	expect((await gerente.post(rota, { ...area, versao: 1, nome: "Outro" })).status).toBe(409);
	expect((await dono.post(rota, { ...area, versao: 1 })).status).toBe(200);
	expect(
		(await dono.post(rota, { ...area, versao: 1, ficha: { acessos: [await idDe("gerente")] } }))
			.status,
	).toBe(200);
	expect(JSON.stringify((await gerente.get(rota)).json)).toContain(area.id);
	expect(JSON.stringify((await dono.get(links)).json)).toContain(casa.id);
	expect((await dono.get(`${rota}/${area.id}/historico`)).status).toBe(200);
	expect((await dono.post(rota, { ...area, versao: 1, nome: "Atrasada" })).status).toBe(409);
	expect((await dono.get(`${rota}/equipe`)).status).toBe(200);
	expect((await dono.delete(`${rota}/${area.id}`, { confirmar: true, versao: 2 })).status).toBe(
		204,
	);
	expect((await dono.get(`/api/imoveis/${casa.id}`)).status).toBe(200);
});

test("pins e limite mensal do Street View", async () => {
	const gerente = como("gerente"),
		admin = como("administrador"),
		rota = "/api/mapeamento/street-view";
	expect(
		(await gerente.post("/api/mapeamento/pins", { nome: "Referência", ponto: [-34, -7] })).status,
	).toBe(201);
	expect((await gerente.get("/api/mapeamento/pins")).status).toBe(200);
	expect((await gerente.get(rota)).status).toBe(403);
	await db.query(
		"insert into consumo_street_view(mes,eventos) values (to_char(current_timestamp at time zone 'America/Los_Angeles','YYYY-MM'),3999) on conflict(mes) do update set eventos=3999",
	);
	expect((await gerente.post(rota, {})).status).toBe(200);
	expect((await admin.get(rota)).json).toMatchObject({ eventos: 4000, avisos: [4000] });
	await db.query(
		"update consumo_street_view set eventos=4999 where mes=to_char(current_timestamp at time zone 'America/Los_Angeles','YYYY-MM')",
	);
	const ultimas = await Promise.all([gerente.post(rota, {}), admin.post(rota, {})]);
	expect(ultimas.map((resposta) => resposta.status).sort()).toEqual([200, 429]);
	expect((await admin.get(rota)).json).toMatchObject({
		eventos: 5000,
		avisos: [4000, 4100, 4200, 4300, 4400, 4500, 4600, 4700, 4800, 4900, 5000],
	});
});

test("renomeia e exclui pins somente com permissão e confirmação", async () => {
	const gerente = como("gerente"),
		admin = como("administrador"),
		corretor = como("corretor"),
		rota = "/api/mapeamento/pins";
	const nome = `Pin ${crypto.randomUUID()}`;
	expect((await corretor.post(rota, { nome, ponto: [-35, -7] })).status).toBe(201);
	const pin = item(
		checked(await corretor.get(rota), 200, listaPins).dados.filter((salvo) => salvo.nome === nome),
	);
	expect(pin.editavel).toBe(true);
	const endereco = `${rota}/${pin.id}`;
	expect((await gerente.put(endereco, { nome: "Não permitido" })).status).toBe(404);
	expect((await gerente.delete(endereco, { confirmar: true })).status).toBe(404);
	for (const perfil of ["marketing", "financeiro"] as const) {
		expect((await como(perfil).put(endereco, { nome: "Não permitido" })).status).toBe(403);
		expect((await como(perfil).delete(endereco, { confirmar: true })).status).toBe(403);
	}
	expect((await corretor.put(endereco, { nome: "" })).status).toBe(400);
	expect((await corretor.delete(endereco, {})).status).toBe(400);
	expect((await corretor.put(endereco, { nome: "Pin atualizado" })).status).toBe(200);
	expect((await admin.put(endereco, { nome: "Referência atualizada" })).status).toBe(200);
	const exclusoes = await Promise.all([
		admin.delete(endereco, { confirmar: true }),
		corretor.delete(endereco, { confirmar: true }),
	]);
	expect(exclusoes.map((resposta) => resposta.status).sort()).toEqual([204, 404]);
	expect((await admin.put(`${rota}/${crypto.randomUUID()}`, { nome: "Ausente" })).status).toBe(404);
});

test("venda da área fecha os imóveis vinculados uma única vez e só pela gestão", async () => {
	const gerente = como("gerente");
	const casa = await novoImovel("gerente", { finalidade: "venda", valor_venda: 200000 });
	await db.query("UPDATE imoveis SET latitude=-7.0002,longitude=-34.9998 WHERE id=$1", [casa.id]);
	const area = {
		id: crypto.randomUUID(),
		versao: 0,
		nome: `Venda ${crypto.randomUUID()}`,
		cor: "#287244",
		pasta: "",
		opacidade: 40,
		compartilhada: true,
		pontos: [
			[-35, -7],
			[-34.999, -7],
			[-35, -7.001],
		],
		imoveis: [casa.id],
	};
	expect((await gerente.post("/api/mapeamento", area)).status).toBe(200);
	const comprador = checked(
		await gerente.post("/api/contatos", { nome: `Comprador ${crypto.randomUUID()}` }),
		201,
		contactWriteResponse,
	).dados.id;
	const venda = {
		versao: 1,
		data: "2026-01-20",
		comprador,
		imoveis: [
			{
				id: casa.id,
				valor: 190000,
				atualizado_em: (await ficha("gerente", casa.id)).atualizado_em,
			},
		],
	};
	const rota = `/api/mapeamento/${area.id}/venda`;

	for (const perfil of ["corretor", "marketing", "financeiro"] as const)
		expect((await como(perfil).post(rota, venda)).status).toBe(403);
	checked(await gerente.post(rota, { ...venda, comprador: undefined }), 400, failureEnvelope);
	checked(
		await gerente.post(`/api/mapeamento/${crypto.randomUUID()}/venda`, venda),
		404,
		failureEnvelope,
	);

	const vendas = await Promise.all([
		gerente.post(rota, venda),
		como("administrador").post(rota, venda),
	]);
	expect(vendas.map((resposta) => resposta.status).sort()).toEqual([200, 409]);
	checked(item(vendas.filter((resposta) => resposta.status === 200)), 200, vendaAreaResposta);
	expect((await ficha("gerente", casa.id)).status).toBe("vendido");
	const { rows } = await db.query<{ negociada: boolean }>(
		"SELECT ficha ? 'negociacao' AS negociada FROM areas_mapeadas WHERE id=$1",
		[area.id],
	);
	expect(item(rows).negociada).toBe(true);
});
