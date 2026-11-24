import { afterAll, describe, expect, test } from "vitest";

import pool from "@crm/domain/src/comum/pool";

import {
	anonimizarContato,
	anonimizarImovel,
	identificadoresReais,
	sobreviventes,
} from "../scripts/imobzi/anonimizar";
import { mapearImovel } from "../scripts/imobzi/importar-imoveis";

afterAll(() => pool.end());

const imovelReal = mapearImovel({
	db_id: 7001,
	code: "AP-101",
	alternative_code: "Apto do Seu Zé",
	building_name: "Casa de Maria Aparecida",
	description: "Falar com Maria no (83) 98888-7777",
	property_type: "casa",
	sale_value: 350_000,
	zipcode: "58046-110",
	address: "Rua Treze de Maio, 452, casa 3",
	address_complement: "Fundos",
	neighborhood: "Manaíra",
	city: "João Pessoa",
	state: "PB",
	bedroom: 3,
	area: 120,
	latitude: -7.1012345,
	longitude: -34.8412345,
	property_block: "Bloco da Maria",
	site_title: "Vendo com Maria",
	site_meta_description: "Maria 98888-7777",
	platform_listing_url: "https://exemplo.com.br/maria",
});

const contatoReal = {
	db_id: 9001,
	code: 12,
	fullname: "Maria Aparecida dos Reis",
	cpf: "529.982.247-25",
	cellphone: { number: "(83) 98888-7777" },
	email: "maria@provedor.com.br",
	notes: "Viaja em julho",
	properties: [{ db_id: 7001 }],
};

describe("anonimizarImovel", () => {
	test("mantém o que é do mercado: tipo, cidade, bairro, preço, medidas e código", () => {
		expect(anonimizarImovel(imovelReal)).toMatchObject({
			imobzi_id: "7001",
			codigo_referencia: "AP-101",
			tipo_imovel: "casa",
			finalidade: "venda",
			status: "disponivel",
			bairro: "Manaíra",
			cidade: "João Pessoa",
			estado: "PB",
			cep: "58046-110",
			valor_venda: 350_000,
			quartos: 3,
			area_total: 120,
		});
	});

	test("troca número e complemento e apaga todo texto livre", () => {
		const anonimo = anonimizarImovel(imovelReal);
		const tudo = JSON.stringify(anonimo);
		for (const trecho of ["452", "casa 3", "Fundos", "Maria", "Seu Zé", "98888", "exemplo.com"])
			expect(tudo, trecho).not.toContain(trecho);
		expect(anonimo.logradouro).toBe("Rua Treze de Maio");
		expect(anonimo.numero).toMatch(/^\d+$/);
		expect(anonimo.titulo).toBe("casa em Manaíra");
	});

	test.each([
		["Rua Treze de Maio 452", "Rua Treze de Maio"],
		["Rua Treze de Maio, nº 452", "Rua Treze de Maio"],
		["Rua Treze de Maio nº 452 apto 12", "Rua Treze de Maio"],
		["Rua Treze de Maio n. 452", "Rua Treze de Maio"],
		["Av. Epitácio Pessoa - 1200", "Av. Epitácio Pessoa"],
		["Av. Epitácio Pessoa s/n", "Av. Epitácio Pessoa"],
		["Rua 13 de Maio, 452", "Rua 13 de Maio"],
		["Rua 13", "Rua 13"],
		["BR 230", "BR 230"],
	])("logradouro '%s' fica '%s'", (address, esperado) => {
		expect(anonimizarImovel(mapearImovel({ db_id: 1, address })).logradouro).toBe(esperado);
	});

	test("o ponto no mapa fica a menos de 2 km, mas nunca no lugar exato", () => {
		const { latitude, longitude } = anonimizarImovel(imovelReal);
		expect(Math.abs(Number(latitude) + 7.1012345)).toBeLessThan(0.015);
		expect(Math.abs(Number(longitude) + 34.8412345)).toBeLessThan(0.015);
		expect(latitude).not.toBeCloseTo(-7.1012345, 4);
		expect(longitude).not.toBeCloseTo(-34.8412345, 4);
	});

	test("imóvel sem ponto continua sem ponto, e reimportar dá o mesmo resultado", () => {
		expect(anonimizarImovel(mapearImovel({ db_id: 1 }))).not.toHaveProperty("latitude");
		expect(anonimizarImovel(imovelReal)).toEqual(anonimizarImovel(imovelReal));
	});
});

describe("anonimizarContato", () => {
	test("nenhum dado da pessoa passa; os vínculos com imóveis ficam", () => {
		const anonimo = anonimizarContato(contatoReal);
		const tudo = JSON.stringify(anonimo);
		for (const trecho of ["Maria", "529", "98888", "provedor", "julho"])
			expect(tudo, trecho).not.toContain(trecho);
		expect(anonimo.db_id).toBe(9001);
		expect(anonimo.properties).toEqual([{ db_id: 7001 }]);
	});

	test("o telefone e o e-mail fictícios não alcançam ninguém", () => {
		const anonimo = anonimizarContato(contatoReal);
		// Celulares brasileiros não começam com 90: ninguém atende esse número.
		expect(anonimo.cellphone?.number).toMatch(/^\(\d{2}\) 90\d{3}-\d{4}$/);
		expect(anonimo.email).toMatch(/@example\.com$/);
	});

	test("campos ausentes continuam ausentes, e empresa continua empresa", () => {
		const minimo = anonimizarContato({ db_id: 1, fullname: "Maria" });
		expect(minimo.cellphone).toBeUndefined();
		expect(minimo.email).toBeUndefined();
		expect(minimo.cnpj).toBeUndefined();
		const empresa = anonimizarContato({ db_id: 2, name: "Reis Ltda", cnpj: "11222333000181" });
		expect(empresa.cnpj).toBeTruthy();
		expect(empresa.cnpj).not.toBe("11222333000181");
	});

	test("é estável por registro e diferente entre registros", () => {
		expect(anonimizarContato(contatoReal)).toEqual(anonimizarContato(contatoReal));
		const contatos = Array.from({ length: 3000 }, (_, indice) =>
			anonimizarContato({ ...contatoReal, db_id: 5_000_000 + indice }),
		);
		expect(new Set(contatos.map((contato) => contato.email)).size).toBe(3000);
		// O gerador de nomes é compartilhado: importar outros antes não muda o resultado.
		const [primeiro] = contatos;
		expect(anonimizarContato({ ...contatoReal, db_id: 5_000_000 })).toEqual(primeiro);
	});
});

describe("sobreviventes", () => {
	const reais = identificadoresReais([
		contatoReal,
		{
			db_id: 7001,
			description: "Ligar (81) 3222-1111, CPF 11144477735",
			owners: [{ cnpj: "11.222.333/0001-81" }],
		},
	]);

	test.each([
		["CPF com pontuação", "cpf 529.982.247-25"],
		["CPF só dígitos", "52998224725"],
		["CPF dentro de texto livre da fonte", "111.444.777-35"],
		["CNPJ", "11222333000181"],
		["celular", "83988887777"],
		["celular com DDI", "+55 (83) 98888-7777"],
		["fixo", "8132221111"],
		["e-mail em maiúsculas", "MARIA@provedor.com.br"],
	])("encontra %s", (_caso, texto) => {
		expect(sobreviventes(reais, [{ observacao: { texto } }])).toBe(1);
	});

	test("não acusa os dados anonimizados nem um id que contém os dígitos", () => {
		const linhas = [
			anonimizarContato(contatoReal),
			anonimizarImovel(imovelReal),
			{ id: "9952998224725" },
		];
		expect(sobreviventes(reais, linhas)).toBe(0);
	});
});
