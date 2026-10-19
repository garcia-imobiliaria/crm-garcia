import { expect, test } from "vitest";

import { restricaoUnicaViolada } from "../../src/comum/erros";

test("reconhece a violação de unicidade direta do pg", () => {
	expect(restricaoUnicaViolada({ code: "23505", constraint: "contratos_imovel_ativo" })).toBe(
		"contratos_imovel_ativo",
	);
});

test("reconhece a violação embrulhada pelo Drizzle (erro original em `cause`)", () => {
	const original = { code: "23505", constraint: "contato_conjuges_pkey" };
	expect(restricaoUnicaViolada(new Error("Failed query", { cause: original }))).toBe(
		"contato_conjuges_pkey",
	);
});

test("ignora outros erros", () => {
	expect(restricaoUnicaViolada({ code: "23503", constraint: "x" })).toBeUndefined();
	expect(restricaoUnicaViolada(new Error("qualquer"))).toBeUndefined();
	expect(restricaoUnicaViolada("texto")).toBeUndefined();
});

test("erros de domínio levam status e mensagens por campo; o de contrato é um deles", async () => {
	const { ErroDominio } = await import("../../src/comum/erros");
	const { ErroContrato } = await import("../../src/contratos/validacaoContrato");
	const erro = new ErroDominio("Contato não encontrado.", 404, {
		campos: { nome: "Obrigatório." },
	});
	expect(erro).toMatchObject({
		message: "Contato não encontrado.",
		status: 404,
		campos: { nome: "Obrigatório." },
	});
	expect(new ErroDominio("Dados inválidos.").status).toBe(400);
	expect(new ErroContrato("Versão inválida.")).toBeInstanceOf(ErroDominio);
});

test("erro de domínio guarda a lista de problemas e a causa", async () => {
	const { ErroDominio } = await import("../../src/comum/erros");
	const causa = new Error("original");
	const erro = new ErroDominio("Título obrigatório. Valor inválido.", 400, {
		erros: ["Título obrigatório.", "Valor inválido."],
		cause: causa,
	});
	expect(erro.erros).toEqual(["Título obrigatório.", "Valor inválido."]);
	expect(erro.cause).toBe(causa);
	expect(erro.campos).toBeUndefined();
});
