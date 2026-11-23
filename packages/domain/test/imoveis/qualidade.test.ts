import assert from "node:assert/strict";

import { test } from "vitest";

import { presente } from "@crm/testing";

import {
	enderecoObrigatorio,
	metaDescricao,
	validarComplementos,
} from "../../src/imoveis/complementosImovel";
import { documentosAplicaveis, qualidade } from "../../src/imoveis/qualidadeImovel";

test("qualidade pondera os itens críticos e não soma suítes duas vezes", () => {
	const imovel = {
		titulo: "Apartamento completo",
		descricao: "Descrição detalhada. ".repeat(15),
		logradouro: "Rua A",
		bairro: "Centro",
		cidade: "João Pessoa",
		estado: "PB",
		cep: "58010000",
		tipo_imovel: "apartamento",
		quartos: 2,
		suites: 2,
		banheiros: 2,
		vagas_garagem: 1,
		area_util: 90,
		finalidade: "venda_aluguel",
		valor_venda: 500000,
		valor_aluguel: 2500,
		valor_iptu: 0,
		valor_condominio: 400,
		proprietarios: [{}],
		caracteristicas: ["cozinha"],
		dados_complementares: { salas: 1, cozinhas: 1, varandas: 1, areas_servico: 1, dependencias: 0 },
		fotos: Array(10).fill({}),
	};
	assert.equal(qualidade(imovel).fotos_minimas, 10);
	assert.equal(qualidade(imovel).percentual, 100);
	assert.deepEqual(qualidade(imovel).pendencias, []);
	const semFoto = qualidade({ ...imovel, fotos: [] });
	assert.equal(semFoto.percentual, 80);
	assert.deepEqual(
		semFoto.pendencias.map((pendencia) => pendencia.codigo),
		["fotos"],
	);
	assert.equal(qualidade({ ...imovel, tipo_imovel: "terreno" }).fotos_minimas, 2);
	const terreno = { ...imovel, tipo_imovel: "terreno", area_util: null, area_total: null };
	assert.deepEqual(
		qualidade({ ...terreno, area_terreno: "300.00" }).pendencias.map(
			(pendencia) => pendencia.codigo,
		),
		[],
	);
	assert.deepEqual(
		qualidade(terreno).pendencias.map((pendencia) => pendencia.codigo),
		["comodos", "area"],
	);
	assert.deepEqual(
		qualidade({ ...imovel, proprietarios: [] }).pendencias.map((pendencia) => pendencia.codigo),
		["proprietario"],
	);
	const pesos = qualidade(imovel).pesos;
	assert.ok(presente(pesos.valores, "peso de valores") > presente(pesos.titulo, "peso de título"));
});
test("documentos aplicáveis variam por tipo, modalidade e situação", () => {
	assert.deepEqual(
		documentosAplicaveis({
			tipo_imovel: "apartamento",
			finalidade: "aluguel",
			status: "disponivel",
		}),
		["ficha_cadastral", "inteiro_teor", "termo_locacao"],
	);
	assert.ok(
		documentosAplicaveis({
			tipo_imovel: "terreno",
			finalidade: "venda",
			status: "vendido",
		}).includes("contrato"),
	);
	assert.ok(
		!documentosAplicaveis({
			tipo_imovel: "apartamento",
			finalidade: "venda",
			status: "disponivel",
		}).includes("termo_locacao"),
	);
});
test("complementos são validados e endereço de Arquivo tem obrigatoriedade própria", () => {
	assert.equal(
		enderecoObrigatorio({ bairro: "Centro", cidade: "João Pessoa", estado: "PB" }, true).length,
		0,
	);
	assert.equal(
		enderecoObrigatorio({ bairro: "Centro", cidade: "João Pessoa", estado: "PB" }).length,
		2,
	);
	for (const caso of [
		{ cozinhas: -1 },
		{ uso: "outro" },
		{ salas: 1.5 },
		{ captador_id: "erro" },
		// Fontes únicas fora dos complementos: colunas e `imovel_proprietarios`.
		{ area_terreno: 300 },
		{ etapa: "pronto" },
		{ proprietarios: [] },
		{ proprietario_id: "0f8fad5b-d9cb-469f-a165-70867728950e" },
		{ observacoes_internas: 5 },
		{ aceita_permuta: "sim" },
		{ desconhecido: 1 },
	])
		assert.ok(validarComplementos(caso).length);
	assert.deepEqual(
		validarComplementos({
			uso: "comercial",
			aceita_permuta: true,
			proximidades: ["Praia"],
			cozinhas: 0,
		}),
		[],
	);
	assert.equal(metaDescricao({ descricao: "<b>Imóvel</b>  disponível" }), "Imóvel disponível");
	assert.equal(metaDescricao({ descricao: "a".repeat(200) }).length, 160);
});
