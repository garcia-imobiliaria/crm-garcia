import assert from "node:assert/strict";

import { test } from "vitest";

import { confirmacaoFechamento, semParametro, textoAviso } from "../lib/avisos";

test("o aviso de falta de permissão tem texto; códigos desconhecidos não mostram nada", () => {
	assert.equal(textoAviso("sem-permissao"), "Você não tem permissão para acessar aquela página.");
	assert.equal(
		textoAviso(["sem-permissao", "outro"]),
		"Você não tem permissão para acessar aquela página.",
	);
	assert.equal(textoAviso("qualquer-coisa"), null);
	assert.equal(textoAviso("toString"), null);
	assert.equal(textoAviso(undefined), null);
	assert.equal(textoAviso([]), null);
});

test("retirar um parâmetro preserva o caminho, os demais parâmetros e a âncora", () => {
	assert.equal(semParametro("http://localhost/?aviso=sem-permissao", "aviso"), "/");
	assert.equal(
		semParametro("http://localhost/?status=vendido&aviso=x&aviso=y&busca=a#mapa", "aviso"),
		"/?status=vendido&busca=a#mapa",
	);
	assert.equal(semParametro("http://localhost/imovel/1", "aviso"), "/imovel/1");
});

test("a confirmação do fechamento só aparece quando o status confirma a modalidade", () => {
	assert.equal(confirmacaoFechamento("venda", "vendido"), "Venda registrada e enviada ao Arquivo.");
	assert.equal(
		confirmacaoFechamento("aluguel", "alugado"),
		"Locação registrada e enviada ao Arquivo.",
	);
	assert.equal(confirmacaoFechamento("venda", "disponivel"), null);
	assert.equal(confirmacaoFechamento("aluguel", "vendido"), null);
	assert.equal(confirmacaoFechamento(null, "vendido"), null);
	assert.equal(confirmacaoFechamento("outra", "vendido"), null);
});
