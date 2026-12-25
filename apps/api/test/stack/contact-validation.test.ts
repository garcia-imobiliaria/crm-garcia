import { expect, test } from "vitest";

import { contactDetailResponse, contactWriteResponse, failureEnvelope } from "@crm/shared";
import { checked, cpf, faker, parsed } from "@crm/testing";

import { como, db } from "../support/stack";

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

test("editar um contato que não existe ou não se vê responde 404 antes de qualquer conferência", async () => {
	const privado = await criar(como("gerente"), {});
	for (const id of [privado.id, "00000000-0000-4000-8000-000000000000"])
		for (const corpo of [{ cpf: "111.111.111-11" }, { cpf: cpf() }])
			expect(
				(await como("corretor").put(`/api/contatos/${id}`, { nome: "Alvo", ...corpo })).status,
			).toBe(404);
});

test("CPF, CNPJ, telefone e CEP inválidos são recusados com o campo apontado", async () => {
	const casos = [
		[{ cpf: "111.111.111-11" }, "cpf", "CPF inválido. Confira os números."],
		[{ cpf: "529.982.247-24" }, "cpf", "CPF inválido. Confira os números."],
		[{ cnpj: "11.222.333/0001-80" }, "cnpj", "CNPJ inválido. Confira os caracteres."],
		[{ cnpj: "12.ABC.345/01DE-36" }, "cnpj", "CNPJ inválido. Confira os caracteres."],
		[{ telefone: "(00) 00000-0000" }, "telefone0", "Telefone inválido. Confira o DDD e o número."],
		[
			{ telefones: [{ numero: celular() }, { numero: "+5520987654321" }] },
			"telefone1",
			"Telefone inválido. Confira o DDD e o número.",
		],
		[{ endereco: { cep: "123" } }, "cep", "CEP inválido. Informe os 8 dígitos."],
	] as const;
	const existente = await criar(como("corretor"), {});
	for (const perfil of ["corretor", "gerente", "administrador"] as const)
		for (const [corpo, campo, mensagem] of casos) {
			const recusa = await como(perfil).post("/api/contatos", { nome: "Inválido", ...corpo });
			expect(recusa.status, JSON.stringify(corpo)).toBe(400);
			expect(parsed(recusa, failureEnvelope)).toEqual({
				sucesso: false,
				mensagem,
				campos: { [campo]: mensagem },
			});
		}
	for (const [corpo] of casos)
		expect(
			(await como("corretor").put(`/api/contatos/${existente.id}`, { nome: "Inválido", ...corpo }))
				.status,
			JSON.stringify(corpo),
		).toBe(400);
});

test("CNPJ alfanumérico, CEP com máscara e telefone de outro país são aceitos", async () => {
	const contato = await criar(como("corretor"), {
		tipo_pessoa: "juridica",
		cnpj: "12.ABC.345/01DE-35",
		endereco: { cep: "58.000-000" },
		telefones: [{ numero: "+1 202 555 0143" }, { numero: "+351912345678" }],
	});
	expect(contato.telefones).toEqual([{ numero: "+12025550143" }, { numero: "+351912345678" }]);
});

test("um contato antigo com dados inválidos continua editável, sem mudá-los", async () => {
	const corretor = como("corretor");
	const gravado = {
		cpf: "22222222222",
		cnpj: "11222333000100",
		telefone: "+550012345",
		telefones: [{ numero: "+550012345" }, { numero: "(00) 1111-1111" }],
		endereco: { cep: "999", cidade: "João Pessoa" },
	};
	const contato = await criar(corretor, {});
	// Como uma importação deixou: gravado direto, sem passar pelas conferências.
	await db.query(
		"UPDATE contatos SET cpf=$2, cnpj=$3, telefone=$4, telefones=$5, endereco=$6 WHERE id=$1",
		[
			contato.id,
			gravado.cpf,
			gravado.cnpj,
			gravado.telefone,
			JSON.stringify(gravado.telefones),
			JSON.stringify(gravado.endereco),
		],
	);
	const url = `/api/contatos/${contato.id}`;
	const novo = celular();
	// O formulário reenvia tudo, com máscara ou com o +55 que acrescenta, e um telefone a mais.
	checked(
		await corretor.put(url, {
			nome: "Antigo revisado",
			cpf: "222.222.222-22",
			cnpj: "11.222.333/0001-00",
			telefones: [
				{ ddi: "55", numero: "+550012345" },
				{ ddi: "55", numero: "+550011111111" },
				{ numero: novo },
			],
			endereco: { cep: "999", cidade: "Cabedelo" },
		}),
		200,
		contactWriteResponse,
	);
	const depois = checked(await corretor.get(url), 200, contactDetailResponse).dados;
	expect(depois.telefones).toEqual([...gravado.telefones, { numero: novo }]);
	expect(depois.telefone).toBe(gravado.telefone);
	expect(depois.endereco).toEqual({ cep: "999", cidade: "Cabedelo" });
	// O editor compacto manda só o telefone principal.
	checked(
		await corretor.put(url, { nome: "Antigo compacto", telefone: "+550012345" }),
		200,
		contactWriteResponse,
	);
	// Mudar o valor inválido por outro inválido é recusado.
	for (const corpo of [
		{ cpf: "33333333333" },
		{ cnpj: "11222333000101" },
		{ telefone: "+550012346" },
		{ telefones: [{ numero: "+550022222222" }] },
		{ endereco: { cep: "998" } },
	])
		expect(
			(await corretor.put(url, { nome: "Antigo", ...corpo })).status,
			JSON.stringify(corpo),
		).toBe(400);
});
