import assert from "node:assert/strict";

import { test } from "vitest";

import { agruparPontos, focoInicial } from "../lib/agrupamento-mapa";

test("pinos pequenos se agrupam somente quando encostam, e se separam com zoom", () => {
	const ponto = { id: "a", latitude: 0, longitude: 0 };
	const distancia = (pixels: number) => ({
		id: "b",
		latitude: 0,
		longitude: (pixels * 360) / (256 * 2 ** 10),
	});
	assert.equal(agruparPontos([ponto, distancia(21)], 10).length, 1);
	assert.equal(agruparPontos([ponto, distancia(23)], 10).length, 2);
	assert.equal(agruparPontos([ponto, distancia(21)], 11).length, 2);
	assert.equal(agruparPontos([ponto, { ...ponto, id: "c" }], 21)[0].itens.length, 2);
});

test("abertura destaca a concentração principal sem perder o acervo original", () => {
	const itens = [
		{ id: "jp", latitude: -7.12, longitude: -34.85 },
		{ id: "cab", latitude: -6.98, longitude: -34.83 },
		{ id: "jp2", latitude: -7.15, longitude: -34.87 },
		{ id: "interior", latitude: -7.2, longitude: -38.5 },
	];
	assert.equal(focoInicial(itens).length, 3);
	assert.equal(itens.length, 4);
	assert.deepEqual(focoInicial([]), []);
	assert.equal(focoInicial(itens.slice(2)).length, 2);
	const dispersos = [itens[0], itens[3], { id: "outro", latitude: -5, longitude: -40 }];
	assert.equal(focoInicial(dispersos).length, 3);
});
