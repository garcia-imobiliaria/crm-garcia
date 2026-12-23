import assert from "node:assert/strict";

import { test } from "vitest";

import {
	lerPosicaoCatalogo,
	paginaDoRetorno,
	textoDaPosicaoCatalogo,
} from "../lib/posicao-catalogo";

test("devolve as páginas vistas e a rolagem guardadas para a mesma consulta", () => {
	const texto = textoDaPosicaoCatalogo({
		chave: "status=disponivel||false",
		paginas: 3,
		topo: 840,
	});
	assert.deepEqual(lerPosicaoCatalogo(texto, "status=disponivel||false"), {
		paginas: 3,
		topo: 840,
	});
});

test("ignora a posição de outra consulta", () => {
	const texto = textoDaPosicaoCatalogo({
		chave: "status=disponivel||false",
		paginas: 3,
		topo: 840,
	});
	assert.equal(lerPosicaoCatalogo(texto, "status=vendido||false"), null);
});

test("ignora o que não é uma posição válida", () => {
	for (const texto of [
		null,
		"",
		"não é json",
		"{}",
		JSON.stringify({ chave: "x", paginas: 2, topo: -1 }),
		JSON.stringify({ chave: "x", paginas: 0, topo: 10 }),
		JSON.stringify({ chave: "x", paginas: 1.5, topo: 10 }),
	])
		assert.equal(lerPosicaoCatalogo(texto, "x"), null, String(texto));
});

test("a volta busca de uma vez as páginas vistas, até o máximo da API", () => {
	assert.deepEqual(paginaDoRetorno(1), { limit: 20, paginas: 1 });
	assert.deepEqual(paginaDoRetorno(3), { limit: 60, paginas: 3 });
	assert.deepEqual(paginaDoRetorno(9), { limit: 100, paginas: 5 });
});
