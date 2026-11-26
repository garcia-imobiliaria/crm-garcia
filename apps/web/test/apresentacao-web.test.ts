import assert from "node:assert/strict";

import { test } from "vitest";

test("cartões usam título alternativo e evitam duplicar o edifício", async () => {
	const { tituloImovel, enderecoCard } = await import("../lib/apresentacao-imovel");
	assert.equal(
		tituloImovel({ tipo_imovel: "apartamento", codigo_referencia: "25", titulo: " " }),
		"Apartamento cód. 25",
	);
	assert.equal(tituloImovel({ tipo_imovel: "casa", codigo_referencia: "52" }), "Casa cód. 52");
	assert.equal(tituloImovel({ titulo: "FLAMBOYANT", codigo_referencia: "2" }), "FLAMBOYANT");
	const imovel = {
		tipo_imovel: "apartamento",
		titulo: "FLAMBOYANT",
		nome_condominio: "Flamboyant",
		logradouro: "Rua das Flores",
		numero: "406",
		numero_apartamento: "201",
	};
	assert.equal(enderecoCard(imovel), "Rua das Flores, 406, apt 201");
	assert.equal(enderecoCard({ ...imovel, titulo: "Vista para o mar" }), "Flamboyant, 406, apt 201");
});
test("imagem maior preserva uploads, URLs assinadas e outros hosts", async () => {
	const { fotoAmpliada } = await import("../lib/foto-url");
	assert.equal(
		fotoAmpliada("https://lh3.googleusercontent.com/abc_DEF-1"),
		"https://lh3.googleusercontent.com/abc_DEF-1=s1600",
	);
	for (const url of [
		"/api/fotos/0b7c1e2a-5d6f-4a8b-9c0d-1e2f3a4b5c6d",
		"https://example.com/foto.jpg",
		"https://lh3.googleusercontent.com/abc?token=x",
		"https://lh3.googleusercontent.com/abc=s400",
		"https://lh3.googleusercontent.com.evil.example/abc",
	])
		assert.equal(fotoAmpliada(url), url);
});

test("área do terreno e construída alimentam o valor por m²", async () => {
	const { areaReferencia } = await import("../lib/apresentacao-imovel");
	assert.equal(
		areaReferencia({ tipo_imovel: "terreno", area_terreno: "300.00", area_total: "500" }),
		300,
	);
	assert.equal(
		areaReferencia({ tipo_imovel: "casa", dados_complementares: { area_construida: 120 } }),
		120,
	);
	assert.equal(
		areaReferencia({ tipo_imovel: "apartamento", area_util: "90", area_total: "120" }),
		90,
	);
});
