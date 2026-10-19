import { expect, test } from "vitest";

import {
	editRequestListResponse,
	failureEnvelope,
	propertyWriteResponse,
	reviewResponse,
} from "@crm/shared";
import { checked, faker, presente, rawItems } from "@crm/testing";

import { como, ficha, idDe, novoImovel } from "../support/stack";

import type { StackResponse } from "@crm/testing";

/**
 * Checks that an edit became a pending request (202) and returns it.
 *
 * @param resposta - Response of the `PUT /api/imoveis/:id`.
 *
 * @returns The pending-request body with its id.
 */
function pendente(resposta: StackResponse) {
	const corpo = checked(resposta, 202, propertyWriteResponse);
	if (!("pendente" in corpo))
		throw new Error(`Edição aplicada em vez de pendente: ${resposta.text}`);
	return corpo;
}

/**
 * Reviews an edit request.
 *
 * @param perfil - Profile of the reviewer.
 * @param id - Request id.
 * @param decisao - `aprovar` or `negar`.
 *
 * @returns The response.
 */
function revisar(perfil: Parameters<typeof como>[0], id: string, decisao: "aprovar" | "negar") {
	return como(perfil).post(`/api/solicitacoes-edicao/${id}/revisao`, { decisao });
}

test("edições de terceiros aguardam aprovação; decisão única e recusa preserva cadastro", async () => {
	const imovel = await novoImovel("gerente", {
		visivel_corretores: true,
		finalidade: "venda",
		valor_venda: 250000,
	});
	const url = `/api/imoveis/${imovel.id}`;
	const corretor = como("corretor");
	const pedido = pendente(await corretor.put(url, { titulo: "Título proposto" }));
	expect(pedido.pendente).toBe(true);
	const id = pedido.solicitacao_id;
	expect((await ficha("gerente", imovel.id)).titulo).toBe(imovel.titulo);
	expect((await corretor.put(url, { titulo: "Duplicado" })).status).toBe(409);
	expect((await revisar("corretor", id, "aprovar")).status).toBe(403);
	expect((await revisar("marketing", id, "aprovar")).status).toBe(403);
	checked(await revisar("gerente", id, "aprovar"), 200, reviewResponse);
	expect((await ficha("gerente", imovel.id)).titulo).toBe("Título proposto");
	expect((await revisar("administrador", id, "negar")).status).toBe(409);

	const novo = pendente(await corretor.put(url, { valor_venda: 333000 }));
	checked(await revisar("administrador", novo.solicitacao_id, "negar"), 200, reviewResponse);
	expect(Number((await ficha("gerente", imovel.id)).valor_venda)).toBe(250000);

	const lista = checked(
		await corretor.get("/api/solicitacoes-edicao?status=todos"),
		200,
		editRequestListResponse,
	).dados;
	const corretorId = await idDe("corretor");
	const gerenteId = await idDe("gerente");
	expect(lista.every((solicitacao) => solicitacao.solicitado_por === corretorId)).toBe(true);
	expect(
		lista.some((solicitacao) => solicitacao.id === id && solicitacao.revisado_por === gerenteId),
	).toBe(true);
});

test("aprovação detecta alterações concorrentes e permite resolver pedido de imóvel excluído", async () => {
	const imovel = await novoImovel("gerente", { visivel_corretores: true, finalidade: "venda" });
	const url = `/api/imoveis/${imovel.id}`;
	const pedido = pendente(await como("corretor").put(url, { valor_venda: 300000 }));
	checked(await como("gerente").put(url, { valor_venda: 310000 }), 200, propertyWriteResponse);
	expect((await revisar("gerente", pedido.solicitacao_id, "aprovar")).status).toBe(409);
	expect(Number((await ficha("gerente", imovel.id)).valor_venda)).toBe(310000);
	expect((await como("gerente").delete(url)).status).toBe(204);
	expect((await revisar("gerente", pedido.solicitacao_id, "aprovar")).status).toBe(409);
	checked(await revisar("gerente", pedido.solicitacao_id, "negar"), 200, reviewResponse);
});

test("pedido de campo complementar não expõe dados privados no snapshot e aprova sem apagá-los", async () => {
	const segredo = `Privado da gestão ${faker.string.alpha(10)}`;
	const imovel = await novoImovel("gerente", {
		titulo: "",
		visivel_corretores: true,
		dados_complementares: { observacoes_internas: segredo, aceita_permuta: false },
	});
	const pedido = pendente(
		await como("corretor").put(`/api/imoveis/${imovel.id}`, {
			dados_complementares: { aceita_permuta: true },
		}),
	);
	const lista = await como("corretor").get("/api/solicitacoes-edicao");
	checked(lista, 200, editRequestListResponse);
	// Corpo bruto: o snapshot não pode trazer nenhuma chave além das que o corretor pediu.
	const salvo = presente(
		rawItems(lista).find((solicitacao) => solicitacao.id === pedido.solicitacao_id),
		"pedido",
	);
	expect(salvo).toHaveProperty(["base", "dados_complementares"], { aceita_permuta: false });
	expect(JSON.stringify(salvo)).not.toContain(segredo);
	checked(await revisar("gerente", pedido.solicitacao_id, "aprovar"), 200, reviewResponse);
	const final = await ficha("gerente", imovel.id);
	expect(final.dados_complementares?.observacoes_internas).toBe(segredo);
	expect(final.dados_complementares?.aceita_permuta).toBe(true);
});

test("revisão e lista de pedidos de edição: filtros inválidos, pedido inexistente e corpo de erro enxuto", async () => {
	const imovel = await novoImovel("gerente", { visivel_corretores: true, finalidade: "venda" });
	const url = `/api/imoveis/${imovel.id}`;
	const pedido = pendente(await como("corretor").put(url, { valor_venda: 300000 }));
	checked(await como("gerente").put(url, { valor_venda: 310000 }), 200, propertyWriteResponse);
	const conflito = await revisar("gerente", pedido.solicitacao_id, "aprovar");
	checked(conflito, 409, failureEnvelope);
	// Corpo bruto: o erro traz só `sucesso` e `mensagem`, sem o status interno.
	expect(Object.keys(JSON.parse(conflito.text) as object).sort()).toEqual(["mensagem", "sucesso"]);
	checked(await revisar("gerente", faker.string.uuid(), "negar"), 404, failureEnvelope);
	checked(
		await como("gerente").post(`/api/solicitacoes-edicao/${pedido.solicitacao_id}/revisao`, {
			decisao: "talvez",
		}),
		400,
		failureEnvelope,
	);
	for (const consulta of ["status=arquivada", "page=0", "page=abc"])
		checked(
			await como("gerente").get(`/api/solicitacoes-edicao?${consulta}`),
			400,
			failureEnvelope,
		);
});
