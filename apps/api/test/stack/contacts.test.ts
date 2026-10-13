import {
	acknowledgement,
	contactDetailResponse,
	contactListResponse,
	contactWriteResponse,
	formOptionsResponse,
	propertyWriteResponse,
} from "@crm/shared";
import { checked, item } from "@crm/testing";
import { expect, test } from "vitest";
import { como, ficha, novoImovel } from "../support/stack";

/**
 * Lists contacts as the manager sees them and returns their ids.
 *
 * @param query - Query string without `?`.
 *
 * @returns The ids on the first page.
 */
async function idsListados(query: string): Promise<string[]> {
	const lista = checked(
		await como("gerente").get(`/api/contatos?${query}`),
		200,
		contactListResponse,
	);
	return lista.dados.map((c) => c.id);
}

test("contatos únicos em vários papéis, percentuais e edição de cônjuge", async () => {
	const corretor = como("corretor");
	const a = checked(
		await corretor.post("/api/contatos", { nome: "Contato A", conjuge_nome: "Cônjuge A" }),
		201,
		contactWriteResponse,
	).dados;
	const b = checked(
		await corretor.post("/api/contatos", { nome: "Contato B", tipo_pessoa: "juridica" }),
		201,
		contactWriteResponse,
	).dados;
	const i = await novoImovel("corretor", {
		proprietarios: [
			{ id: a.id, percentual: 50 },
			{ id: b.id, percentual: 50 },
		],
		dados_complementares: {
			captador_contato_id: a.id,
			corretores: [a.id, b.id],
		},
	});
	const url = `/api/imoveis/${i.id}`;
	const salvo = await ficha("corretor", i.id);
	expect(salvo.proprietarios).toHaveLength(2);
	expect(salvo.responsaveis?.corretor).toBe("Contato A, Contato B");
	expect(salvo.responsaveis?.captador).toBe("Contato A");
	for (const corpo of [
		{ proprietarios: [{ id: a.id, percentual: 40 }] },
		{ dados_complementares: { corretores: [a.id, a.id] } },
	])
		expect((await corretor.put(url, corpo)).status).toBe(400);

	const privado = checked(
		await como("gerente").post("/api/contatos", { nome: "Contato privado" }),
		201,
		contactWriteResponse,
	).dados;
	expect(
		(await corretor.put(url, { dados_complementares: { corretores: [privado.id] } })).status,
	).toBe(400);
	expect(
		(await corretor.put(`/api/contatos/${privado.id}`, { nome: "Não autorizado" })).status,
	).toBe(404);
	checked(
		await corretor.put(`/api/contatos/${a.id}`, {
			nome: "Contato A revisado",
			conjuge_nome: "Novo cônjuge",
		}),
		200,
		contactWriteResponse,
	);
	const opcoes = checked(await corretor.get("/api/opcoes-cadastro"), 200, formOptionsResponse);
	expect(opcoes.contatos.find((c) => c.id === a.id)?.conjuge_nome).toBe("Novo cônjuge");

	checked(
		await corretor.put(url, {
			proprietarios: [{ id: b.id, percentual: 100 }],
			dados_complementares: {
				corretores: [],
				captador_contato_id: null,
			},
		}),
		200,
		propertyWriteResponse,
	);
	const final = await ficha("corretor", i.id);
	expect(final.proprietarios).toHaveLength(1);
	expect(item(final.proprietarios ?? []).id).toBe(b.id);
	expect(final.responsaveis?.corretor).toBeNull();
});

test("contatos: duplicidade normalizada, concorrência, edição parcial e dados antigos preservados", async () => {
	const gerente = como("gerente");
	const c = checked(
		await gerente.post("/api/contatos", {
			nome: "Identidade Única",
			telefone: "(83) 98888-1122",
			email: "unico@exemplo.test",
			cpf: "123.456.789-01",
			rg: "12.345-X",
			papeis: ["lead"],
		}),
		201,
		contactWriteResponse,
	).dados;
	for (const extra of [
		{ telefone: "+55 83 98888 1122" },
		{ email: " UNICO@EXEMPLO.TEST " },
		{ cpf: "12345678901" },
		{ rg: "12345X" },
	])
		expect(
			(await como("corretor").post("/api/contatos", { nome: "Tentativa repetida", ...extra }))
				.status,
		).toBe(409);
	const simultaneos = await Promise.all(
		[1, 2].map((n) =>
			gerente.post("/api/contatos", {
				nome: `Concorrente ${String(n)}`,
				email: "concorrencia@exemplo.test",
			}),
		),
	);
	expect(simultaneos.map((r) => r.status).sort()).toEqual([201, 409]);
	checked(
		await gerente.put(`/api/contatos/${c.id}`, { nome: "Nome revisado" }),
		200,
		contactWriteResponse,
	);
	const detalhe = checked(
		await gerente.get(`/api/contatos/${c.id}`),
		200,
		contactDetailResponse,
	).dados;
	expect(detalhe.telefone).toBe(c.telefone);
	expect(detalhe.cpf).toBe(c.cpf);
	expect(detalhe.historico.length).toBeGreaterThanOrEqual(2);
	expect((await como("corretor").get(`/api/contatos/${c.id}`)).status).toBe(404);
	expect((await como("marketing").get("/api/contatos")).status).toBe(403);
	expect(await idsListados("tipo=lead&busca=Nome")).toContain(c.id);
	expect(await idsListados("tipo=recentes&busca=Nome%20revisado")).toContain(c.id);
	checked(
		await gerente.post(`/api/contatos/${c.id}/historico`, { texto: "Ligação de acompanhamento" }),
		201,
		acknowledgement,
	);

	const im = await novoImovel("gerente", { titulo: "Imóvel do inquilino" });
	const vinculos = `/api/contatos/${c.id}/vinculos`;
	checked(
		await gerente.post(vinculos, { imovel_id: im.id, papel: "inquilino" }),
		200,
		acknowledgement,
	);
	expect(await idsListados("tipo=inquilino&busca=Nome%20revisado")).toContain(c.id);
	const ficha = checked(
		await gerente.get(`/api/contatos/${c.id}`),
		200,
		contactDetailResponse,
	).dados;
	expect(ficha.imoveis.some((x) => x.id === im.id && x.papeis.includes("inquilino"))).toBe(true);
	expect(ficha.historico.some((x) => x.texto === "Ligação de acompanhamento")).toBe(true);
	checked(
		await gerente.post(vinculos, { imovel_id: im.id, papel: "inquilino", remover: true }),
		200,
		acknowledgement,
	);
	const depois = checked(
		await gerente.get(`/api/contatos/${c.id}`),
		200,
		contactDetailResponse,
	).dados;
	expect(depois.imoveis.some((x) => x.id === im.id)).toBe(false);
});

test("contato vinculado como interessado aparece na lista e na ficha conforme o contrato", async () => {
	const gerente = como("gerente");
	const c = checked(
		await gerente.post("/api/contatos", { nome: "Interessado no imóvel" }),
		201,
		contactWriteResponse,
	).dados;
	const im = await novoImovel("gerente", { titulo: "Imóvel de interesse" });
	checked(
		await gerente.post(`/api/contatos/${c.id}/vinculos`, {
			imovel_id: im.id,
			papel: "interessado",
		}),
		200,
		acknowledgement,
	);
	const lista = checked(
		await gerente.get("/api/contatos?busca=Interessado%20no%20im%C3%B3vel"),
		200,
		contactListResponse,
	).dados;
	expect(lista.find((x) => x.id === c.id)?.papeis).toEqual(["interessado"]);
	const detalhe = checked(
		await gerente.get(`/api/contatos/${c.id}`),
		200,
		contactDetailResponse,
	).dados;
	expect(detalhe.papeis_efetivos).toEqual(["interessado"]);
});
