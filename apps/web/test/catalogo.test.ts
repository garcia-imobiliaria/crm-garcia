import assert from "node:assert/strict";

import { test } from "vitest";

import { lerPaginaCatalogo } from "../lib/catalogo";

const resposta = (corpo: unknown, status = 200) => Response.json(corpo, { status });
const pagina = {
	sucesso: true,
	dados: [{ id: "a", titulo: "Casa", valor_venda: "100000.00", latitude: -7.1 }],
	page: 1,
	limit: 20,
	total: 1,
	total_paginas: 1,
	localizacao: { com: 1, sem: 0 },
};

test("devolve a página de imóveis validada, sem perder campos", async () => {
	const lida = await lerPaginaCatalogo(resposta(pagina), "Padrão");
	assert.equal(lida.total_paginas, 1);
	assert.deepEqual(lida.dados, pagina.dados);
	assert.deepEqual(lida.localizacao, { com: 1, sem: 0 });
});

test("aceita itens do Arquivo, com data e origem do evento", async () => {
	const item = { id: "e", data_evento: "2026-10-01", origem: "fechamento", dados: { titulo: "X" } };
	const lida = await lerPaginaCatalogo(resposta({ ...pagina, dados: [item] }), "Padrão");
	assert.deepEqual(lida.dados, [item]);
});

test("usa os erros de validação da API, depois a mensagem", async () => {
	await assert.rejects(
		lerPaginaCatalogo(
			resposta({ sucesso: false, mensagem: "Filtro inválido.", erros: ["a", "b"] }, 400),
			"Padrão",
		),
		{ message: "a b" },
	);
	await assert.rejects(
		lerPaginaCatalogo(resposta({ sucesso: false, mensagem: "Sem acesso." }, 403), "Padrão"),
		{ message: "Sem acesso." },
	);
});

test("resposta fora do contrato vira a mensagem padrão", async () => {
	await assert.rejects(lerPaginaCatalogo(resposta({ sucesso: true, dados: "x" }), "Padrão"), {
		message: "Padrão",
	});
	await assert.rejects(lerPaginaCatalogo(resposta(pagina, 500), "Padrão"), { message: "Padrão" });
});
