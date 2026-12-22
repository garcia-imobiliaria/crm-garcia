import { expect, test } from "vitest";

import {
	acknowledgement,
	contactDetailResponse,
	contactListResponse,
	contactSpouseResponse,
	contactWriteResponse,
	failureEnvelope,
	formOptionsResponse,
} from "@crm/shared";
import { checked, parsed } from "@crm/testing";

import { como, stack } from "../support/stack";

const inexistente = "00000000-0000-4000-8000-000000000000";

/**
 * Creates a contact as the manager.
 *
 * @param nome - Contact name.
 * @param extra - Other fields of the body.
 *
 * @returns The created contact.
 */
async function criar(nome: string, extra: Record<string, unknown> = {}) {
	return checked(
		await como("gerente").post("/api/contatos", { nome, ...extra }),
		201,
		contactWriteResponse,
	).dados;
}

test("qualificação do contato: nacionalidade, estado civil, profissão e órgão expedidor", async () => {
	const gerente = como("gerente");
	const contato = await criar("Qualificação QA", {
		rg: "1234567",
		orgao_expedidor: " SSP/PB ",
		nacionalidade: "Brasileira",
		estado_civil: "casada",
		profissao: "Professora",
	});
	expect(contato).toMatchObject({
		orgao_expedidor: "SSP/PB",
		nacionalidade: "Brasileira",
		estado_civil: "casada",
		profissao: "Professora",
	});
	const ficha = checked(
		await gerente.get(`/api/contatos/${contato.id}`),
		200,
		contactDetailResponse,
	);
	expect(ficha.dados.profissao).toBe("Professora");

	// Edição parcial preserva o que não veio; texto vazio limpa o campo.
	checked(
		await gerente.put(`/api/contatos/${contato.id}`, { nome: contato.nome, profissao: "" }),
		200,
		contactWriteResponse,
	);
	const editado = checked(
		await gerente.get(`/api/contatos/${contato.id}`),
		200,
		contactDetailResponse,
	);
	expect(editado.dados.profissao).toBeNull();
	expect(editado.dados.nacionalidade).toBe("Brasileira");

	for (const corpo of [
		{ nome: "Inválido QA", profissao: "x".repeat(201) },
		{ nome: "Inválido QA", nacionalidade: 10 },
		{ nome: "Inválido QA", orgao_expedidor: ["SSP"] },
	]) {
		const resposta = await gerente.post("/api/contatos", corpo);
		expect(resposta.status, JSON.stringify(corpo)).toBe(400);
		parsed(resposta, failureEnvelope);
	}
});

test("cônjuge: só entre pessoas físicas, em qualquer lado do vínculo", async () => {
	const gerente = como("gerente");
	const pessoa = await criar("Cônjuge física QA");
	const empresa = await criar("Cônjuge jurídica QA", { tipo_pessoa: "juridica" });
	for (const [origem, destino] of [
		[pessoa.id, empresa.id],
		[empresa.id, pessoa.id],
	]) {
		const resposta = await gerente.post(`/api/contatos/${origem}/relacoes`, {
			contato_id: destino,
			tipo: "conjuge",
		});
		expect(resposta.status).toBe(400);
		expect(parsed(resposta, failureEnvelope).mensagem).toMatch(/pessoas físicas/);
	}
	// Uma empresa continua podendo ter outros vínculos com a pessoa.
	checked(
		await gerente.post(`/api/contatos/${pessoa.id}/relacoes`, {
			contato_id: empresa.id,
			tipo: "empresa",
		}),
		200,
		acknowledgement,
	);
});

test("cônjuge: um por contato, opções livres e liberação ao remover o vínculo", async () => {
	const gerente = como("gerente");
	const conjugeA = await criar("Cônjuge A QA");
	const conjugeB = await criar("Cônjuge B QA");
	const conjugeC = await criar("Cônjuge C QA");
	const empresa = await criar("Cônjuge Empresa QA", { tipo_pessoa: "juridica" });

	const livre = checked(
		await gerente.get(`/api/contatos/${conjugeA.id}/conjuges`),
		200,
		contactSpouseResponse,
	).dados;
	expect(livre).toMatchObject({ conjuge_id: null, possui_conjuge: false, sem_acesso: false });
	const opcoes = livre.opcoes.map((opcao) => opcao.id);
	expect(opcoes).toEqual(expect.arrayContaining([conjugeB.id, conjugeC.id]));
	expect(opcoes).not.toContain(conjugeA.id);
	expect(opcoes).not.toContain(empresa.id);

	checked(
		await gerente.post(`/api/contatos/${conjugeA.id}/relacoes`, {
			contato_id: conjugeB.id,
			tipo: "conjuge",
		}),
		200,
		acknowledgement,
	);
	const casado = checked(
		await gerente.get(`/api/contatos/${conjugeA.id}/conjuges`),
		200,
		contactSpouseResponse,
	).dados;
	expect(casado).toMatchObject({ conjuge_id: conjugeB.id, possui_conjuge: true, opcoes: [] });
	expect(
		checked(
			await gerente.get(`/api/contatos/${conjugeC.id}/conjuges`),
			200,
			contactSpouseResponse,
		).dados.opcoes.map((opcao) => opcao.id),
	).not.toEqual(expect.arrayContaining([conjugeA.id]));

	// Lista e opções do formulário marcam quem já tem cônjuge.
	const lista = checked(
		await gerente.get("/api/contatos?busca=C%C3%B4njuge"),
		200,
		contactListResponse,
	).dados;
	expect(lista.find((item) => item.id === conjugeA.id)?.possui_conjuge).toBe(true);
	expect(lista.find((item) => item.id === conjugeC.id)?.possui_conjuge).toBe(false);
	const form = checked(await gerente.get("/api/opcoes-cadastro"), 200, formOptionsResponse);
	expect(form.contatos.find((item) => item.id === conjugeB.id)?.possui_conjuge).toBe(true);

	// Segundo cônjuge, por qualquer lado do par, é recusado.
	for (const [origem, destino] of [
		[conjugeA.id, conjugeC.id],
		[conjugeC.id, conjugeB.id],
	]) {
		const resposta = await gerente.post(`/api/contatos/${origem}/relacoes`, {
			contato_id: destino,
			tipo: "conjuge",
		});
		expect(resposta.status).toBe(409);
		expect(parsed(resposta, failureEnvelope).mensagem).toMatch(/cônjuge/);
	}
	// Outros vínculos com a mesma pessoa continuam livres.
	checked(
		await gerente.post(`/api/contatos/${conjugeA.id}/relacoes`, {
			contato_id: conjugeC.id,
			tipo: "irmao",
		}),
		200,
		acknowledgement,
	);

	checked(
		await gerente.post(`/api/contatos/${conjugeB.id}/relacoes`, {
			contato_id: conjugeA.id,
			tipo: "conjuge",
			remover: true,
		}),
		200,
		acknowledgement,
	);
	checked(
		await gerente.post(`/api/contatos/${conjugeA.id}/relacoes`, {
			contato_id: conjugeC.id,
			tipo: "conjuge",
		}),
		200,
		acknowledgement,
	);
	expect(
		checked(await gerente.get(`/api/contatos/${conjugeC.id}/conjuges`), 200, contactSpouseResponse)
			.dados.conjuge_id,
	).toBe(conjugeA.id);
});

test("cônjuges: perfis, contato sem acesso e cônjuge oculto ao corretor", async () => {
	const gerente = como("gerente");
	const compartilhado = await criar("Cônjuge visível QA", { privado: false });
	const privado = await criar("Cônjuge privado QA", { privado: true });
	checked(
		await gerente.post(`/api/contatos/${compartilhado.id}/relacoes`, {
			contato_id: privado.id,
			tipo: "conjuge",
		}),
		200,
		acknowledgement,
	);
	const url = (id: string) => `/api/contatos/${id}/conjuges`;
	expect((await stack.anonymous().get(url(compartilhado.id))).status).toBe(401);
	for (const perfil of ["marketing", "financeiro"] as const)
		expect((await como(perfil).get(url(compartilhado.id))).status, perfil).toBe(403);
	expect((await gerente.get(url(inexistente))).status).toBe(404);

	const corretor = como("corretor");
	expect((await corretor.get(url(privado.id))).status).toBe(404);
	const visto = checked(
		await corretor.get(url(compartilhado.id)),
		200,
		contactSpouseResponse,
	).dados;
	expect(visto).toEqual({ conjuge_id: null, possui_conjuge: true, sem_acesso: true, opcoes: [] });
	expect(
		checked(await como("administrador").get(url(compartilhado.id)), 200, contactSpouseResponse)
			.dados.conjuge_id,
	).toBe(privado.id);
});

test("cônjuges simultâneos para a mesma pessoa: um vínculo vence, o outro é recusado", async () => {
	const gerente = como("gerente");
	const disputaA = await criar("Disputa A QA");
	const disputaB = await criar("Disputa B QA");
	const disputaC = await criar("Disputa C QA");
	const respostas = await Promise.all([
		gerente.post(`/api/contatos/${disputaA.id}/relacoes`, {
			contato_id: disputaB.id,
			tipo: "conjuge",
		}),
		gerente.post(`/api/contatos/${disputaA.id}/relacoes`, {
			contato_id: disputaC.id,
			tipo: "conjuge",
		}),
	]);
	expect(respostas.map((resposta) => resposta.status).sort()).toEqual([200, 409]);
	const relacoes = checked(
		await gerente.get(`/api/contatos/${disputaA.id}`),
		200,
		contactDetailResponse,
	).dados.relacoes.filter((relacao) => relacao.tipo === "conjuge");
	expect(relacoes).toHaveLength(1);
});
