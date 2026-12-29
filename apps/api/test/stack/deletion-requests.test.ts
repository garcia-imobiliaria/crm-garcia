import { expect, test } from "vitest";

import {
	createdIdResponse,
	deletionRequestListResponse,
	failureEnvelope,
	reviewResponse,
} from "@crm/shared";
import { checked, faker } from "@crm/testing";

import { como, db, novoImovel } from "../support/stack";

/** Reason the reviewer gives in every refusal of this file. */
const MOTIVO = "O imóvel continua disponível.";

/**
 * Reviews a deletion request.
 *
 * @param perfil - Profile of the reviewer.
 * @param id - Request id.
 * @param decisao - `aprovar` or `negar`.
 *
 * @returns The response.
 */
function revisar(perfil: Parameters<typeof como>[0], id: string, decisao: "aprovar" | "negar") {
	return como(perfil).post(`/api/solicitacoes-exclusao/${id}/revisao`, {
		decisao,
		...(decisao === "negar" ? { motivo: MOTIVO } : {}),
	});
}

test("corretor solicita; gerente nega ou aprova; histórico sobrevive à exclusão", async () => {
	const imovel = await novoImovel("corretor", { fotos: ["https://example.com/teste.jpg"] });
	const pedidos = `/api/imoveis/${imovel.id}/solicitacoes-exclusao`;
	const corretor = como("corretor");
	const primeira = checked(
		await corretor.post(pedidos, { motivo: "Cadastro duplicado" }),
		201,
		createdIdResponse,
	).dados.id;
	expect((await como("financeiro").get(`/api/imoveis/${imovel.id}`)).status).toBe(200);
	expect((await corretor.post(pedidos, {})).status).toBe(409);
	expect((await revisar("corretor", primeira, "aprovar")).status).toBe(403);
	checked(await revisar("gerente", primeira, "negar"), 200, reviewResponse);
	expect((await como("financeiro").get(`/api/imoveis/${imovel.id}`)).status).toBe(200);

	const segunda = checked(await corretor.post(pedidos, {}), 201, createdIdResponse).dados.id;
	const respostas = await Promise.all(
		(["gerente", "administrador"] as const).map((perfil) => revisar(perfil, segunda, "aprovar")),
	);
	expect(respostas.map((resposta) => resposta.status).sort()).toEqual([200, 409]);
	expect((await como("financeiro").get(`/api/imoveis/${imovel.id}`)).status).toBe(404);
	const fotos = await db.query<{ n: number }>(
		"SELECT count(*)::int AS n FROM imovel_fotos WHERE imovel_id = $1",
		[imovel.id],
	);
	expect(fotos.rows[0]?.n).toBe(0);
	const historico = checked(
		await corretor.get("/api/solicitacoes-exclusao?status=aprovada"),
		200,
		deletionRequestListResponse,
	).dados.find((solicitacao) => solicitacao.id === segunda);
	expect(historico).toBeDefined();
	expect(historico?.imovel_id).toBeNull();
	expect(historico?.titulo_imovel).toBe(imovel.titulo);
	expect(historico?.revisor).toBeTruthy();
});

test("exclusão direta resolve pedido pendente e impede segunda decisão", async () => {
	const imovel = await novoImovel("corretor");
	const pedido = checked(
		await como("corretor").post(`/api/imoveis/${imovel.id}/solicitacoes-exclusao`, {}),
		201,
		createdIdResponse,
	).dados;
	expect((await como("gerente").delete(`/api/imoveis/${imovel.id}`)).status).toBe(204);
	expect((await revisar("administrador", pedido.id, "negar")).status).toBe(409);
});

test("pedidos de exclusão: motivo longo, imóvel invisível, pedido inexistente e filtros inválidos", async () => {
	const oculto = await novoImovel("gerente", { visivel_corretores: false });
	const pedidos = `/api/imoveis/${oculto.id}/solicitacoes-exclusao`;
	checked(await como("corretor").post(pedidos, {}), 404, failureEnvelope);
	const proprio = await novoImovel("corretor");
	checked(
		await como("corretor").post(`/api/imoveis/${proprio.id}/solicitacoes-exclusao`, {
			motivo: "x".repeat(2001),
		}),
		400,
		failureEnvelope,
	);
	const inexistente = await revisar("gerente", faker.string.uuid(), "negar");
	checked(inexistente, 404, failureEnvelope);
	expect(Object.keys(JSON.parse(inexistente.text) as object).sort()).toEqual([
		"mensagem",
		"sucesso",
	]);
	for (const consulta of ["status=arquivada", "page=0", "page=abc"])
		checked(
			await como("gerente").get(`/api/solicitacoes-exclusao?${consulta}`),
			400,
			failureEnvelope,
		);
});

test("recusar a exclusão pede o motivo e o mostra ao corretor", async () => {
	const imovel = await novoImovel("corretor");
	const { id } = checked(
		await como("corretor").post(`/api/imoveis/${imovel.id}/solicitacoes-exclusao`, {}),
		201,
		createdIdResponse,
	).dados;
	const rota = `/api/solicitacoes-exclusao/${id}/revisao`;
	for (const motivo of [undefined, " ", "x".repeat(2001)])
		checked(await como("gerente").post(rota, { decisao: "negar", motivo }), 400, failureEnvelope);
	checked(await revisar("gerente", id, "negar"), 200, reviewResponse);
	const lista = checked(
		await como("corretor").get("/api/solicitacoes-exclusao?status=negada"),
		200,
		deletionRequestListResponse,
	).dados;
	expect(lista.find((solicitacao) => solicitacao.id === id)).toMatchObject({
		motivo_recusa: MOTIVO,
		visto_em: null,
	});
});
