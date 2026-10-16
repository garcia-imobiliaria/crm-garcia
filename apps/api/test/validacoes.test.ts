import assert from "node:assert/strict";

import { test } from "vitest";

import criarLimitador from "../src/middlewares/limitarLogin";
import { grupoTipo } from "../src/services/caracteristicas";
import { validarDadosImovel, validarValoresFinalidade } from "../src/validacoes/imovel";
import { validarCredenciais } from "../src/validacoes/usuario";

import type { Request, Response } from "express";

test("normaliza campos opcionais e preserva tipos importados", () => {
	const { dados, erros } = validarDadosImovel({
		titulo: "  Flat no centro ",
		tipo_imovel: "Flat",
		finalidade: "venda",
		valor_venda: "200000.50",
		quartos: "",
		area_util: "",
		estado: "ce",
	});
	assert.deepEqual(erros, []);
	assert.equal(dados.titulo, "Flat no centro");
	assert.equal(dados.tipo_imovel, "Flat");
	assert.equal(dados.quartos, 0);
	assert.equal(dados.area_util, null);
	assert.equal(dados.estado, "CE");
	assert.equal(dados.valor_venda, 200000.5);
});

test("rejeita payloads malformados, valores inválidos e campos protegidos", () => {
	for (const body of [
		null,
		[],
		{ titulo: 10 },
		{ quartos: -1 },
		{ quartos: 2.5 },
		{ area_util: "abc" },
		{ valor_venda: true },
		{ valor_venda: 1.123 },
		{ valor_venda: Infinity },
		{ mobiliado: "false" },
		{ estado: "XX" },
		{ criado_por: "outro" },
		{ status: "qualquer" },
		{ fotos: [] },
	]) {
		assert.ok(validarDadosImovel(body, true).erros.length, JSON.stringify(body));
	}
	assert.ok(
		validarDadosImovel({
			titulo: "Imóvel",
			tipo_imovel: "casa",
			finalidade: "venda",
			fotos: ["javascript:alert(1)"],
		}).erros.length,
	);
});

test("dupla finalidade exige os dois preços; atualização parcial permite descrição", () => {
	assert.equal(
		validarValoresFinalidade({ finalidade: "venda_aluguel", valor_venda: 10 }).length,
		1,
	);
	assert.deepEqual(
		validarValoresFinalidade({ finalidade: "venda_aluguel", valor_venda: 10, valor_aluguel: 2 }),
		[],
	);
	assert.deepEqual(validarDadosImovel({ descricao: "Nova descrição" }, true).erros, []);
});

test("temporada exige diária positiva e valida limites e combinações", () => {
	for (const valor_temporada of [null, "", 0, -1])
		assert.ok(validarValoresFinalidade({ finalidade: "temporada", valor_temporada }).length);
	for (const valor_temporada of ["abc", true, 1.234, 1e12])
		assert.ok(validarDadosImovel({ valor_temporada }, true).erros.length);
	assert.deepEqual(
		validarValoresFinalidade({
			finalidade: "venda_aluguel_temporada",
			valor_venda: 100,
			valor_aluguel: 10,
			valor_temporada: 2.5,
		}),
		[],
	);
	assert.equal(validarValoresFinalidade({ finalidade: "venda_aluguel_temporada" }).length, 3);
	for (const finalidade of ["", "todos", "temporada_venda", ["temporada"]])
		assert.ok(validarDadosImovel({ finalidade }, true).erros.length);
});

test("valida credenciais sem coerção de senha e sem truncamento bcrypt", () => {
	assert.deepEqual(
		validarCredenciais(
			{ nome: "Ana", email: "ana@example.com", senha: "senha-teste-123", perfil: "gerente" },
			true,
		),
		[],
	);
	for (const body of [
		null,
		{ email: 10, senha: {} },
		{ nome: "Ana", email: "ana@example.com", senha: "a".repeat(73) },
		{ nome: "Ana", email: "ana@example.com", senha: "abcdefgh", perfil: "root" },
	])
		assert.ok(validarCredenciais(body, true).length);
});

test("limite de login expira e informa Retry-After", () => {
	let tempo = 0;
	const limitar = criarLimitador({ max: 2, janela: 1000, agora: () => tempo });
	const req = { ip: "127.0.0.1" } as Request;
	let chamadas = 0;
	const cabecalhos: Record<string, string> = {};
	const resposta: { statusCode?: number; dados?: unknown } = {};
	const res = {
		set(chave: string, valor: string) {
			cabecalhos[chave] = valor;
		},
		status(status: number) {
			resposta.statusCode = status;
			return this;
		},
		json(dados: unknown) {
			resposta.dados = dados;
		},
	} as unknown as Response;
	limitar(req, res, () => chamadas++);
	limitar(req, res, () => chamadas++);
	limitar(req, res, () => chamadas++);
	assert.equal(chamadas, 2);
	assert.equal(resposta.statusCode, 429);
	assert.equal(cabecalhos["Retry-After"], "1");
	tempo = 1001;
	limitar(req, res, () => chamadas++);
	assert.equal(chamadas, 3);
});

test("normaliza contexto de tipos sem reclassificar o valor persistido", () => {
	assert.equal(grupoTipo("Casa de Condomínio"), "residencial");
	assert.equal(grupoTipo("Kitnet / Conjugado"), "residencial");
	assert.equal(grupoTipo("sala_comercial"), "comercial");
	assert.equal(grupoTipo("Terreno"), "terreno");
	assert.equal(grupoTipo("Tipo legado não mapeado"), null);
	assert.deepEqual(
		validarDadosImovel({ caracteristicas: [], em_condominio: null }, true).erros,
		[],
	);
	assert.ok(validarDadosImovel({ caracteristicas: [null] }, true).erros.length);
});
