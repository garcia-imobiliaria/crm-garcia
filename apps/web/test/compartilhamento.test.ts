import assert from "node:assert/strict";

import { test } from "vitest";

import { linkDoWhatsApp, textoDoCompartilhamento } from "../lib/compartilhamento";

const link = "https://exemplo.com/site/imovel/1";

test("o texto leva a saudação, o título em negrito, o lugar e o link", () => {
	assert.equal(
		textoDoCompartilhamento(
			{ titulo: "Casa com quintal", bairro: "Manaíra", cidade: "João Pessoa" },
			link,
		),
		`Olá! Veja este imóvel da Garcia:\n*Casa com quintal*\nManaíra, João Pessoa\n${link}`,
	);
});

test("bairro ou cidade que faltam não deixam vírgula nem linha vazia", () => {
	const inicio = "Olá! Veja este imóvel da Garcia:\n*Casa*\n";
	for (const [bairro, cidade, lugar] of [
		["Manaíra", null, "Manaíra\n"],
		["  ", "João Pessoa", "João Pessoa\n"],
		[null, undefined, ""],
	] as const)
		assert.equal(
			textoDoCompartilhamento({ titulo: "Casa", bairro, cidade }, link),
			`${inicio}${lugar}${link}`,
		);
});

test("caracteres de formatação no título não quebram o negrito", () => {
	const [, linha] = textoDoCompartilhamento(
		{ titulo: "  Casa *nova* _ampla_ ~90m²~ `top`\ncom quintal " },
		link,
	).split("\n");
	assert.equal(linha, "*Casa ∗nova∗ ˍamplaˍ ∼90m²∼ ˋtopˋ com quintal*");
});

test("o WhatsApp recebe o texto inteiro no endereço, sem número de destino", () => {
	const texto = "Olá!\n*Casa & jardim #1*";
	const endereco = new URL(linkDoWhatsApp(texto));
	assert.equal(endereco.origin + endereco.pathname, "https://wa.me/");
	assert.equal(endereco.searchParams.get("text"), texto);
});
