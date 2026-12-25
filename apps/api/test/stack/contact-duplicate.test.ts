import { expect, test } from "vitest";

import { contactWriteResponse, failureEnvelope } from "@crm/shared";
import { checked, cnpj, cpf, faker, parsed, presente } from "@crm/testing";

import { como, idDe } from "../support/stack";

import type { Session } from "@crm/testing";

/**
 * A mobile number no other test uses.
 *
 * @returns The number in international format.
 */
function celular(): string {
	return `+55839${faker.string.numeric({ length: 8, allowLeadingZeros: true })}`;
}

/**
 * An e-mail no other test uses.
 *
 * @returns The address.
 */
function endereco(): string {
	return `repetido.${faker.string.alphanumeric(10).toLowerCase()}@teste.example`;
}

/**
 * Creates a contact and checks the 201 against the contract.
 *
 * @param sessao - Session that creates it.
 * @param corpo - Contact body.
 *
 * @returns The created contact.
 */
async function criar(sessao: Session, corpo: Record<string, unknown>) {
	const nome = `Contato ${faker.string.alphanumeric(8)}`;
	return checked(await sessao.post("/api/contatos", { nome, ...corpo }), 201, contactWriteResponse)
		.dados;
}

test("repetido que a pessoa pode ver: a recusa diz o nome e leva ao contato", async () => {
	const corretor = como("corretor");
	const campos = [
		["cpf", "CPF", cpf()],
		["cnpj", "CNPJ", cnpj()],
		["rg", "RG", faker.string.numeric(9)],
		["email", "e-mail", endereco()],
		["telefone", "telefone", celular()],
	] as const;
	for (const [campo, rotulo, valor] of campos) {
		const dono = await criar(corretor, { [campo]: valor });
		const recusa = await corretor.post("/api/contatos", {
			nome: "Tentativa repetida",
			[campo]: valor,
		});
		expect(recusa.status, campo).toBe(409);
		const corpo = parsed(recusa, failureEnvelope);
		expect(corpo.mensagem).toBe(`Já existe um contato com este ${rotulo}: ${dono.nome}.`);
		expect(corpo.contato_existente).toEqual({ id: dono.id, nome: dono.nome });
		expect(corpo.campos).toEqual({ [campo]: corpo.mensagem });
	}
	// Também pelos telefones adicionais da lista, e ao editar outro contato.
	const numero = celular();
	const dono = await criar(corretor, { telefones: [{ numero: celular() }, { numero }] });
	const editado = await criar(corretor, {});
	const recusa = await corretor.put(`/api/contatos/${editado.id}`, {
		nome: editado.nome,
		telefones: [{ numero: celular() }, { numero }],
	});
	expect(recusa.status).toBe(409);
	expect(parsed(recusa, failureEnvelope).contato_existente).toEqual({
		id: dono.id,
		nome: dono.nome,
	});
});

test("a gestão vê o contato repetido privado de outra pessoa", async () => {
	const documento = cpf();
	const dono = await criar(como("corretor"), { cpf: documento });
	for (const perfil of ["gerente", "administrador"] as const) {
		const recusa = await como(perfil).post("/api/contatos", { nome: "Repetido", cpf: documento });
		expect(recusa.status, perfil).toBe(409);
		expect(parsed(recusa, failureEnvelope).contato_existente, perfil).toEqual({
			id: dono.id,
			nome: dono.nome,
		});
	}
});

test("repetido que a pessoa não pode ver: a recusa não revela nada sobre ele", async () => {
	const corretor = como("corretor");
	const idCorretor = await idDe("corretor");
	const segredo = {
		nome: `Reservado ${faker.string.alphanumeric(10)}`,
		cpf: cpf(),
		cnpj: cnpj(),
		rg: faker.string.numeric(9),
		email: endereco(),
		telefone: celular(),
	};
	const privado = await criar(como("gerente"), segredo);
	const bloqueado = await criar(como("gerente"), {
		cpf: cpf(),
		privado: false,
		bloqueados: [idCorretor],
	});
	const proprio = await criar(corretor, {});
	const rotulos = {
		cpf: "CPF",
		cnpj: "CNPJ",
		rg: "RG",
		email: "e-mail",
		telefone: "telefone",
	} as const;
	const tentativas = [
		...(["cpf", "cnpj", "rg", "email", "telefone"] as const).map((campo) => ({
			oculto: privado,
			campo,
			valor: segredo[campo],
		})),
		{
			oculto: bloqueado,
			campo: "cpf" as const,
			valor: presente(bloqueado.cpf ?? undefined, "cpf"),
		},
	];
	for (const { oculto, campo, valor } of tentativas) {
		const corpo = { nome: "Tentativa repetida", [campo]: valor };
		for (const recusa of [
			await corretor.post("/api/contatos", corpo),
			await corretor.put(`/api/contatos/${proprio.id}`, corpo),
		]) {
			expect(recusa.status, campo).toBe(409);
			const mensagem = `Já existe um contato com este ${rotulos[campo]}. Procure a gestão.`;
			expect(recusa.json).toEqual({
				sucesso: false,
				mensagem,
				campos: { [campo]: mensagem },
			});
			for (const proibido of [oculto.id, oculto.nome, oculto.criado_por ?? "sem criador"])
				expect(recusa.text).not.toContain(proibido);
		}
	}
});

test("dois cadastros ao mesmo tempo com o mesmo CPF: um entra, o outro leva até ele", async () => {
	const documento = cpf();
	const respostas = await Promise.all(
		["Primeiro", "Segundo"].map((nome) =>
			como("corretor").post("/api/contatos", { nome, cpf: documento }),
		),
	);
	expect(respostas.map((resposta) => resposta.status).sort()).toEqual([201, 409]);
	const criado = checked(
		presente(respostas.find((resposta) => resposta.status === 201)),
		201,
		contactWriteResponse,
	).dados;
	const recusa = presente(respostas.find((resposta) => resposta.status === 409));
	expect(parsed(recusa, failureEnvelope).contato_existente?.id).toBe(criado.id);
});

test("marketing e financeiro não cadastram nem editam contatos", async () => {
	const documento = cpf();
	const contato = await criar(como("gerente"), { cpf: documento });
	for (const perfil of ["marketing", "financeiro"] as const)
		for (const resposta of [
			await como(perfil).post("/api/contatos", { nome: "Sem acesso", cpf: documento }),
			await como(perfil).put(`/api/contatos/${contato.id}`, { nome: "Sem acesso", cpf: "1" }),
		]) {
			expect(resposta.status, perfil).toBe(403);
			expect(resposta.text).not.toContain(contato.nome);
		}
});

test("o mesmo envio repetido, em seguida ou ao mesmo tempo, cadastra um só contato", async () => {
	const corretor = como("corretor");
	const corpo = {
		id: faker.string.uuid(),
		nome: `Contato ${faker.string.alphanumeric(8)}`,
		telefone: celular(),
		cpf: cpf(),
	};
	const juntas = await Promise.all([
		corretor.post("/api/contatos", corpo),
		corretor.post("/api/contatos", corpo),
	]);
	const depois = await corretor.post("/api/contatos", { ...corpo, nome: "Outro nome" });
	const respostas = [...juntas, depois];
	expect(respostas.map((resposta) => resposta.status).sort()).toEqual([200, 200, 201]);
	for (const resposta of respostas) {
		const salvo = parsed(resposta, contactWriteResponse);
		expect(salvo.dados).toMatchObject({ id: corpo.id, nome: corpo.nome });
		expect(salvo.repetido).toBe(resposta.status === 200 ? true : undefined);
	}
});

test("o id de um cadastro alheio é recusado sem mostrar nada dele, e id malformado é inválido", async () => {
	const corretor = como("corretor");
	const alheio = await criar(como("gerente"), { telefone: celular() });
	const recusa = await corretor.post("/api/contatos", { id: alheio.id, nome: "Tentativa" });
	expect(checked(recusa, 409, failureEnvelope)).toEqual({
		sucesso: false,
		mensagem: "Não foi possível cadastrar. Recarregue a página e tente de novo.",
	});
	const malformado = await corretor.post("/api/contatos", { id: "123", nome: "Tentativa" });
	expect(checked(malformado, 400, failureEnvelope).mensagem).toBe(
		"Identificador do cadastro inválido.",
	);
	for (const perfil of ["marketing", "financeiro"] as const)
		checked(
			await como(perfil).post("/api/contatos", { id: alheio.id, nome: "Tentativa" }),
			403,
			failureEnvelope,
		);
});
