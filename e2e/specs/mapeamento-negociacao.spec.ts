import { formOptions, propertyCreatedResponse, propertyDetailResponse } from "@crm/shared";
import { buildProperty, checked } from "@crm/testing";

import { expect, test } from "../fixtures";

test("venda em lote exige todos os valores, respeita perfis e não fecha parcialmente", async ({
	api,
}) => {
	const gerente = await api.como("gerente");
	const casas = [];
	for (const nome of ["Casa A", "Casa B"]) {
		const casa = checked(
			await gerente.post(
				"/api/imoveis",
				buildProperty({
					titulo: nome,
					finalidade: "venda",
					latitude: -7.0002,
					longitude: -34.9998,
				}),
			),
			201,
			propertyCreatedResponse,
		).dados;
		casas.push(
			checked(await gerente.get(`/api/imoveis/${casa.id}`), 200, propertyDetailResponse).dados,
		);
	}
	const id = crypto.randomUUID(),
		area = {
			id,
			versao: 0,
			nome: "Venda integrada",
			cor: "#ff0000",
			pasta: "",
			opacidade: 100,
			compartilhada: false,
			pontos: [
				[-35, -7],
				[-34.999, -7],
				[-35, -7.001],
			],
			imoveis: casas.map((item) => item.id),
		};
	expect((await gerente.post("/api/mapeamento", area)).status).toBe(200);
	const comprador = formOptions.parse((await gerente.get("/api/opcoes-cadastro")).json).contatos[0]!
		.id;
	const venda = {
		versao: 1,
		data: "2026-01-20",
		comprador,
		imoveis: casas.map((item) => ({
			id: item.id,
			valor: 150000.12,
			atualizado_em: item.atualizado_em,
		})),
	};
	for (const perfil of ["corretor", "marketing", "financeiro"] as const)
		expect((await (await api.como(perfil)).post(`/api/mapeamento/${id}/venda`, venda)).status).toBe(
			403,
		);
	expect(
		(await gerente.post(`/api/mapeamento/${id}/venda`, { ...venda, comprador: "" })).status,
	).toBe(400);
	expect((await gerente.post(`/api/mapeamento/${crypto.randomUUID()}/venda`, venda)).status).toBe(
		404,
	);
	expect(
		(
			await gerente.post(`/api/mapeamento/${id}/venda`, {
				...venda,
				imoveis: venda.imoveis.slice(0, 1),
			})
		).status,
	).toBe(409);
	const invalida = {
		...venda,
		imoveis: venda.imoveis.map((item, indice) =>
			indice ? { ...item, atualizado_em: "2000-01-01T00:00:00Z" } : item,
		),
	};
	expect((await gerente.post(`/api/mapeamento/${id}/venda`, invalida)).status).toBe(409);
	for (const casa of casas)
		expect(
			checked(await gerente.get(`/api/imoveis/${casa.id}`), 200, propertyDetailResponse).dados
				.status,
		).toBe("disponivel");
	const respostas = await Promise.all([
		gerente.post(`/api/mapeamento/${id}/venda`, venda),
		gerente.post(`/api/mapeamento/${id}/venda`, venda),
	]);
	expect(respostas.map((item) => item.status).sort()).toEqual([200, 409]);
	for (const casa of casas) {
		const ficha = checked(
			await gerente.get(`/api/imoveis/${casa.id}`),
			200,
			propertyDetailResponse,
		).dados;
		expect(ficha.status).toBe("vendido");
		expect(ficha.fechamentos).toHaveLength(1);
		expect(ficha.publicado_site).toBe(false);
	}
	expect((await gerente.get("/api/mapeamento")).json).toMatchObject({
		dados: expect.arrayContaining([expect.objectContaining({ id, negociada: true })]),
	});
});

test("vínculo fora de 50 metros é rejeitado sem alterar ficha", async ({ api }) => {
	const gerente = await api.como("gerente");
	const casa = checked(
		await gerente.post("/api/imoveis", buildProperty({ latitude: -8, longitude: -35 })),
		201,
		propertyCreatedResponse,
	).dados;
	const area = {
		id: crypto.randomUUID(),
		versao: 0,
		nome: "Limite de distância",
		cor: "#ff0000",
		pasta: "",
		opacidade: 100,
		compartilhada: false,
		pontos: [
			[-35, -7],
			[-34.999, -7],
			[-35, -7.001],
		],
	};
	expect((await gerente.post("/api/mapeamento", area)).status).toBe(200);
	expect(
		(
			await gerente.post("/api/mapeamento", {
				...area,
				versao: 1,
				nome: "Não persistir",
				imoveis: [casa.id],
			})
		).status,
	).toBe(400);
	expect(
		(await gerente.put(`/api/mapeamento/${area.id}/imoveis`, { imovel: casa.id, incluir: true }))
			.status,
	).toBe(400);
	expect((await gerente.get("/api/mapeamento")).json).toMatchObject({
		dados: expect.arrayContaining([
			expect.objectContaining({ id: area.id, nome: area.nome, versao: 1 }),
		]),
	});
});
