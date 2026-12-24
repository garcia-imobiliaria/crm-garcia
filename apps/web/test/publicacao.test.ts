import assert from "node:assert/strict";

import { test } from "vitest";

import { estaNoSite, motivosForaDoSite } from "../lib/publicacao";

const publicado = { publicado_site: true, ativo: true, status: "disponivel" } as const;

test("está no site o imóvel publicado, ativo e disponível ou em negociação", () => {
	assert.equal(estaNoSite(publicado), true);
	assert.equal(estaNoSite({ ...publicado, status: "reservado" }), true);
	// Como na vitrine (`ativo IS DISTINCT FROM FALSE`): sem valor não é inativo.
	assert.equal(estaNoSite({ ...publicado, ativo: null }), true);
});

test("não está no site sem publicação, inativo, vendido ou alugado", () => {
	for (const fora of [
		{ publicado_site: false },
		{ publicado_site: null },
		{ ativo: false },
		{ status: "vendido" },
		{ status: "alugado" },
		{ status: "inativo" },
	] as const)
		assert.equal(estaNoSite({ ...publicado, ...fora }), false, JSON.stringify(fora));
});

test("os motivos dizem o que impede o envio", () => {
	assert.deepEqual(motivosForaDoSite(publicado), []);
	assert.deepEqual(motivosForaDoSite({ ...publicado, publicado_site: false }), [
		"“Publicar no site” está desligado.",
	]);
	assert.deepEqual(motivosForaDoSite({ ...publicado, status: "vendido" }), [
		"O imóvel está vendido.",
	]);
	assert.deepEqual(motivosForaDoSite({ ...publicado, status: "alugado" }), [
		"O imóvel está alugado.",
	]);
	assert.deepEqual(motivosForaDoSite({ publicado_site: null, ativo: false, status: "inativo" }), [
		"O imóvel está inativo.",
		"“Publicar no site” está desligado.",
	]);
});
