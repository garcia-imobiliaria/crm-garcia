import assert from "node:assert/strict";

import { test } from "vitest";

import {
	estaNoSite,
	motivosForaDoSite,
	mudancaDePrecoNoSite,
	precoNoSite,
} from "../lib/publicacao";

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

test("a price nobody hid is on the site, as the showcase shows it", () => {
	assert.equal(precoNoSite({}, "venda"), true);
	assert.equal(
		precoNoSite({ mostrar_valor_site: null, dados_complementares: null }, "aluguel"),
		true,
	);
	assert.equal(precoNoSite({ dados_complementares: { exibir_valor_venda: true } }, "venda"), true);
});

test("a price is off the site when it, or every price, was hidden", () => {
	const soVendaOculta = { dados_complementares: { exibir_valor_venda: false } };
	assert.equal(precoNoSite(soVendaOculta, "venda"), false);
	assert.equal(precoNoSite(soVendaOculta, "aluguel"), true);
	const tudoOculto = {
		mostrar_valor_site: false,
		dados_complementares: { exibir_valor_venda: true },
	};
	assert.equal(precoNoSite(tudoOculto, "venda"), false);
	assert.equal(precoNoSite(tudoOculto, "aluguel"), false);
});

test("changing one price writes only that price", () => {
	assert.deepEqual(mudancaDePrecoNoSite({}, "venda", false), {
		dados_complementares: { exibir_valor_venda: false },
	});
	assert.deepEqual(mudancaDePrecoNoSite({ mostrar_valor_site: true }, "aluguel", true), {
		dados_complementares: { exibir_valor_aluguel: true },
	});
});

test("showing one price of a property that hid them all keeps the other one hidden", () => {
	assert.deepEqual(mudancaDePrecoNoSite({ mostrar_valor_site: false }, "venda", true), {
		mostrar_valor_site: true,
		dados_complementares: { exibir_valor_venda: true, exibir_valor_aluguel: false },
	});
});
