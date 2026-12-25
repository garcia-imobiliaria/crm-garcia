import { describe, expect, test } from "vitest";

import { propertyDetailsSchema, propertyInput } from "@crm/shared";

import {
	mudancasDoPedido,
	nomesDasCaracteristicas,
	OPCOES_CAMPOS,
	ROTULOS_CAMPOS,
} from "../lib/campos-imovel";

const CATALOGO = { piscina: "Piscina", varanda_gourmet: "Varanda gourmet", cama: "Cama" };

/** Campos que a API aceita ao editar um imóvel, fora os que só valem no cadastro. */
const CAMPOS = [
	...Object.keys(propertyInput.shape).filter(
		(campo) => !["dados_complementares", "fotos"].includes(campo),
	),
	...Object.keys(propertyDetailsSchema.shape),
];

describe("mudancasDoPedido", () => {
	test("todo campo que a API aceita tem rótulo", () => {
		expect(CAMPOS.filter((campo) => !(campo in ROTULOS_CAMPOS))).toEqual([]);
	});

	test.each([
		["situacao", propertyInput.shape.situacao.unwrap().unwrap().options],
		["status", propertyInput.shape.status.unwrap().unwrap().options],
		["uso", propertyDetailsSchema.shape.uso.unwrap().unwrap().options],
		["orientacao_solar", propertyDetailsSchema.shape.orientacao_solar.unwrap().unwrap().options],
		["chave_local", propertyDetailsSchema.shape.chave_local.unwrap().unwrap().options],
	] as const)("toda opção de %s tem nome", (campo, opcoes) => {
		expect(OPCOES_CAMPOS[campo].map(([valor]) => valor).sort()).toEqual([...opcoes].sort());
	});

	test("cada campo vira uma linha, com o rótulo e o valor do formulário", () => {
		expect(
			mudancasDoPedido(
				{
					dados_complementares: {
						aceita_permuta: true,
						varandas: 2,
						orientacao_solar: "norte",
						taxas_extras: 50,
						dimensoes_terreno: null,
					},
					situacao: "em_construcao",
					quartos: 4,
					valor_venda: 610000,
					finalidade: "venda_aluguel",
					tipo_imovel: "sala_comercial",
				},
				{
					dados_complementares: {
						aceita_permuta: null,
						varandas: 1,
						orientacao_solar: null,
						taxas_extras: 0,
						dimensoes_terreno: "10x20",
					},
					situacao: "pronto",
					quartos: 3,
					valor_venda: "580000.00",
					finalidade: "venda",
					tipo_imovel: "galpao",
				},
				CATALOGO,
			).map((linha) => [linha.rotulo, linha.antes, linha.depois]),
		).toEqual([
			["Tipo", "Galpão", "Sala comercial"],
			["Etapa da construção", "Pronto", "Em construção"],
			["Aceita permuta", "Não informado", "Sim"],
			["Modalidades do negócio", "Venda", "Venda e Aluguel"],
			["Valor de venda", "R$ 580.000,00", "R$ 610.000,00"],
			["Taxas extras", "R$ 0,00", "R$ 50,00"],
			["Quartos", "3", "4"],
			["Varandas", "1", "2"],
			["Dimensões do terreno", "10x20", "Não informado"],
			["Posição do sol", "Não informado", "Face norte"],
		]);
	});

	test("listas mostram só o que entra e o que sai, pelo nome", () => {
		expect(
			mudancasDoPedido(
				{
					caracteristicas: ["piscina", "cozinha_antiga"],
					dados_complementares: {
						proximidades: ["Praia", "Escola"],
						vistoria_mobilia: { "quartos:1": ["cama"], "salas:2": [] },
					},
				},
				{
					caracteristicas: ["varanda_gourmet", "cozinha_antiga"],
					dados_complementares: {
						proximidades: ["Praia"],
						vistoria_mobilia: { "salas:2": ["cama"] },
					},
				},
				CATALOGO,
			),
		).toEqual([
			{
				campo: "caracteristicas",
				rotulo: "Características",
				incluir: ["Piscina"],
				retirar: ["Varanda gourmet"],
			},
			{ campo: "proximidades", rotulo: "Próximo a", incluir: ["Escola"], retirar: [] },
			{
				campo: "vistoria_mobilia",
				rotulo: "Mobília da vistoria",
				incluir: ["Cama (Quarto 1)"],
				retirar: ["Cama (Sala 2)"],
			},
		]);
	});

	test("trocar uma característica por outra de mesmo nome aparece", () => {
		const nomes = nomesDasCaracteristicas([
			{ codigo: "piscina_privativa", nome: "Piscina", categoria: "gerais" },
			{ codigo: "piscina_condominio", nome: "Piscina", categoria: "condominio" },
		]);
		expect(
			mudancasDoPedido(
				{ caracteristicas: ["piscina_condominio"] },
				{ caracteristicas: ["piscina_privativa"] },
				nomes,
			),
		).toEqual([
			{
				campo: "caracteristicas",
				rotulo: "Características",
				incluir: ["Piscina (condomínio)"],
				retirar: ["Piscina"],
			},
		]);
	});

	test("campo enviado sem mudança não aparece", () => {
		expect(
			mudancasDoPedido(
				{ titulo: "Casa", valor_venda: 10, caracteristicas: ["cama"], area_util: 80 },
				{ titulo: "Casa", valor_venda: "10.00", caracteristicas: ["cama"], area_util: "80.00" },
				CATALOGO,
			),
		).toEqual([]);
	});

	test("um pedido antigo com dado desconhecido nunca mostra código de objeto", () => {
		const texto = JSON.stringify(
			mudancasDoPedido(
				{ campo_antigo: { chave: 1 }, dados_complementares: { captador_id: "id-de-alguem" } },
				{},
				CATALOGO,
			),
		);
		expect(texto).toContain("Campo antigo");
		expect(texto).not.toMatch(/object Object|id-de-alguem/);
	});
});
