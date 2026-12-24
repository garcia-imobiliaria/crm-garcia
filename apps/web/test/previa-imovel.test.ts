import assert from "node:assert/strict";

import { test } from "vitest";

import { descricaoDaPrevia } from "../lib/previa-imovel";

const fim = "Conheça os detalhes e fale com a Garcia.";

test("a prévia traz o nome do tipo, os quartos, o bairro e a cidade, sem preço", () => {
	assert.equal(
		descricaoDaPrevia({
			tipo_imovel: "apartamento",
			quartos: 3,
			bairro: "Manaíra",
			cidade: "João Pessoa",
		}),
		`Apartamento com 3 quartos em Manaíra, João Pessoa. ${fim}`,
	);
});

test("o tipo nunca sai como está no banco", () => {
	for (const [tipo, rotulo] of [
		["sala_comercial", "Sala comercial"],
		["galpao", "Galpão"],
		["ponto_comercial", "Ponto comercial"],
	] as const)
		assert.equal(
			descricaoDaPrevia({ tipo_imovel: tipo, cidade: "João Pessoa" }),
			`${rotulo} em João Pessoa. ${fim}`,
		);
});

test("um quarto fica no singular; zero ou não informado não aparece", () => {
	assert.equal(
		descricaoDaPrevia({ tipo_imovel: "casa", quartos: 1, bairro: "Bessa" }),
		`Casa com 1 quarto em Bessa. ${fim}`,
	);
	for (const quartos of [0, null, undefined])
		assert.equal(
			descricaoDaPrevia({ tipo_imovel: "casa", quartos, bairro: "", cidade: null }),
			`Casa. ${fim}`,
		);
});
