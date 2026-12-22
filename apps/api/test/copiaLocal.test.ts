// Anonimização da cópia local (F-17): o que é de pessoas vira fictício e estável, o que é do imóvel
// fica, e a verificação encontra qualquer identificador ou nome real que tenha sobrado.
import { describe, expect, test } from "vitest";

import { isValidCpf } from "@crm/testing";

import {
	anonimizarContato,
	anonimizarDadosContrato,
	anonimizarEnvio,
	anonimizarFicha,
	anonimizarUsuario,
	contextoDosContatos,
	semConversa,
} from "../scripts/copia-local/anonimizacao";
import {
	descreverFalha,
	exigirLocal,
	problemasDoDestino,
	sqlParaOServidor,
} from "../scripts/copia-local/banco";
import { documentoFicticio, rgFicticio, telefoneFicticio } from "../scripts/copia-local/pessoas";
import { cobrir, cobrirJson } from "../scripts/copia-local/textos";
import { colherReais, contarSobreviventes } from "../scripts/copia-local/verificacao";

import type { LinhaContato } from "../scripts/copia-local/anonimizacao";

const maria: LinhaContato = {
	id: "c0000000-0000-4000-8000-000000000001",
	nome: "Maria Aparecida dos Reis",
	tipo_pessoa: "fisica",
	telefone: "(83) 98888-7777",
	telefones: [
		{ ddi: "55", numero: "(83) 98888-7777" },
		{ ddi: "55", numero: "83977776666" },
	],
	email: "maria@provedor.com.br",
	cpf: "52998224725",
	cnpj: null,
	rg: "SSPPB12345",
	conjuge_nome: "José Carlos dos Reis",
	dados_bancarios: {
		banco: "Banco do Brasil",
		agencia: "1234",
		conta: "56789-0",
		tipo: "corrente",
		titular: "Maria Aparecida dos Reis",
		documento: "529.982.247-25",
		pix_tipo: "email",
		pix: "maria@provedor.com.br",
	},
};

const joao: LinhaContato = {
	id: "c0000000-0000-4000-8000-000000000002",
	nome: "João Batista Lima",
	tipo_pessoa: "fisica",
	telefone: "",
	telefones: [],
	email: null,
	cpf: "11144477735",
	cnpj: null,
	rg: null,
	conjuge_nome: null,
	dados_bancarios: {},
};

const contexto = contextoDosContatos([maria, joao], ["Hermano Garcia Neto"]);

describe("cobrir", () => {
	test.each([
		["Falar com Maria Aparecida dos Reis hoje", "Falar com [nome] hoje"],
		["Casa de MARIA APARECIDA DOS REIS", "Casa de [nome]"],
		["Chave com Joao Batista Lima", "Chave com [nome]"],
		["Ligar (83) 98888-7777 ou 3222-1111", "Ligar [fone] ou [fone]"],
		["CPF 529.982.247-25 e CNPJ 11.222.333/0001-81", "CPF [documento] e CNPJ [documento]"],
		["Escreva para Maria@provedor.com.br.", "Escreva para [e-mail]."],
		[
			"Casa de 3 quartos, 120 m², R$ 350.000,00, IPTU 2023-2024",
			"Casa de 3 quartos, 120 m², R$ 350.000,00, IPTU 2023-2024",
		],
		["Bairro Santana, perto da Maria", "Bairro Santana, perto da Maria"],
	])("'%s' vira '%s'", (texto, esperado) => {
		expect(cobrir(texto, contexto.nomes)).toBe(esperado);
	});

	test("um nome dentro de outra palavra não é coberto", () => {
		expect(cobrir("Joao Batista Limatech", contexto.nomes)).toBe("Joao Batista Limatech");
	});

	test("num JSON, ids e links ficam e o resto é coberto", () => {
		expect(
			cobrirJson(
				{
					imovel_id: "83988887777",
					url: "https://media.example/83988887777.jpg",
					clausulas: ["O LOCADOR Maria Aparecida dos Reis, fone 83988887777"],
				},
				contexto.nomes,
			),
		).toEqual({
			imovel_id: "83988887777",
			url: "https://media.example/83988887777.jpg",
			clausulas: ["O LOCADOR [nome], fone [fone]"],
		});
	});
});

describe("pessoas fictícias", () => {
	test("o documento fictício é válido, diferente do real e no mesmo formato", () => {
		const pontuado = documentoFicticio("x", "529.982.247-25");
		expect(pontuado).toMatch(/^\d{3}\.\d{3}\.\d{3}-\d{2}$/);
		expect(isValidCpf(pontuado.replaceAll(/\D/g, ""))).toBe(true);
		expect(pontuado).not.toBe("529.982.247-25");
		expect(documentoFicticio("x", "52998224725")).toMatch(/^\d{11}$/);
		expect(documentoFicticio("x", "11.222.333/0001-81")).toMatch(
			/^\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}$/,
		);
	});

	test("o telefone fictício mantém o formato e começa com 90 depois do DDD, que ninguém atende", () => {
		expect(telefoneFicticio("x", "(83) 98888-7777")).toMatch(/^\(\d{2}\) 90\d{3}-\d{4}$/);
		expect(telefoneFicticio("x", "83988887777")).toMatch(/^\d{2}90\d{7}$/);
		expect(telefoneFicticio("x", "+5583988887777")).toMatch(/^\+55\d{2}90\d{7}$/);
		expect(telefoneFicticio("x", "(83) 3222-1111")).toMatch(/^\(\d{2}\) 90\d{3}-\d{4}$/);
	});

	test("o RG troca só os dígitos", () => {
		const documentoRg = rgFicticio("x", "SSPPB12345");
		expect(documentoRg).toMatch(/^SSPPB\d{5}$/);
		expect(documentoRg).not.toBe("SSPPB12345");
	});
});

describe("anonimizarContato", () => {
	const anonimo = anonimizarContato(maria, contexto);

	test("nenhum dado da pessoa passa; o tipo de pessoa fica", () => {
		const tudo = JSON.stringify(anonimo);
		for (const trecho of [
			"Maria",
			"Reis",
			"José",
			"52998224725",
			"529.982",
			"98888",
			"97777",
			"provedor",
			"12345",
			"56789",
		])
			expect(tudo, trecho).not.toContain(trecho);
		expect(anonimo.tipo_pessoa).toBe("fisica");
	});

	test("o mesmo número real dá o mesmo número fictício no telefone principal e na lista", () => {
		expect(anonimo.telefones).toHaveLength(2);
		expect(anonimo.telefones?.[0]?.numero).toBe(anonimo.telefone);
		expect(anonimo.telefones?.[1]?.numero).not.toBe(anonimo.telefone);
		expect(anonimo.telefones?.[0]?.ddi).toBe("55");
	});

	test("os dados bancários são fictícios, com o banco real e a chave PIX do tipo certo", () => {
		expect(anonimo.dados_bancarios).toMatchObject({
			banco: "Banco do Brasil",
			tipo: "corrente",
			pix_tipo: "email",
			titular: anonimo.nome,
			pix: anonimo.email,
		});
		expect(anonimo.dados_bancarios?.documento).toBe(
			anonimo.cpf?.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, "$1.$2.$3-$4"),
		);
	});

	test("campos vazios continuam vazios, e é estável", () => {
		const outro = anonimizarContato(joao, contexto);
		expect(outro).toMatchObject({
			telefone: "",
			email: null,
			rg: null,
			conjuge_nome: null,
			dados_bancarios: {},
		});
		expect(anonimizarContato(maria, contexto)).toEqual(anonimo);
		expect(outro.nome).not.toBe(anonimo.nome);
	});

	test("empresa recebe nome de empresa e CNPJ", () => {
		const empresa = anonimizarContato(
			{
				...joao,
				id: "c0000000-0000-4000-8000-000000000003",
				nome: "Reis Ltda",
				tipo_pessoa: "juridica",
				cpf: null,
				cnpj: "11222333000181",
			},
			contexto,
		);
		expect(empresa.cnpj).toMatch(/^\d{14}$/);
		expect(empresa.cnpj).not.toBe("11222333000181");
	});
});

describe("anonimizarDadosContrato", () => {
	const dados = {
		locadores: [
			{
				contato_id: maria.id,
				nome: maria.nome,
				cpf: "529.982.247-25",
				telefone: "(83) 98888-7777",
				email: "maria@provedor.com.br",
				endereco: "Rua Treze de Maio, 452",
				conjuge: null,
			},
		],
		locatarios: [
			{
				contato_id: "",
				nome: "João Batista Lima",
				cpf: "111.444.777-35",
				conjuge: { contato_id: "", nome: "Ana Lúcia Lima", cpf: "", rg: "1234567" },
			},
		],
		fiadores: [
			{ contato_id: "", nome: "Pedro Henrique Souza", cpf: "", representante: "Carla Souza Prado" },
		],
		administracao: {
			locadores: [
				{
					pessoa: { contato_id: maria.id, nome: maria.nome, cpf: "52998224725" },
					banco: {
						banco: "Caixa",
						agencia: "0001",
						conta: "123-4",
						pix_tipo: "cpf_cnpj",
						pix: "52998224725",
					},
				},
			],
		},
		clausulas: "O LOCADOR Maria Aparecida dos Reis declara que Pedro Henrique Souza é fiador.",
		imovel_id: "i1",
	};
	const anonimo = anonimizarDadosContrato(dados, "k1", contexto) as typeof dados;
	const fakeMaria = anonimizarContato(maria, contexto);

	test("parte que é contato recebe o fictício do contato, pelo id ou pelo CPF", () => {
		expect(anonimo.locadores[0]).toMatchObject({
			contato_id: maria.id,
			nome: fakeMaria.nome,
			telefone: fakeMaria.telefone,
			email: fakeMaria.email,
			endereco: "Rua Treze de Maio, 452",
		});
		expect(anonimo.locadores[0]?.cpf.replaceAll(/\D/g, "")).toBe(fakeMaria.cpf);
		expect(anonimo.locatarios[0]?.nome).toBe(anonimizarContato(joao, contexto).nome);
	});

	test("cônjuge, fiador e representante sem contato recebem fictícios próprios e estáveis", () => {
		const tudo = JSON.stringify(anonimo);
		for (const trecho of [
			"Ana Lúcia",
			"Pedro Henrique",
			"Carla Souza",
			"1234567",
			"Maria Aparecida",
			"529",
			"98888",
			"provedor",
			"111.444",
		])
			expect(tudo, trecho).not.toContain(trecho);
		expect(anonimizarDadosContrato(dados, "k1", contexto)).toEqual(anonimo);
	});

	test("o banco da parte é fictício e a chave PIX é o documento fictício", () => {
		const banco = anonimo.administracao.locadores[0]?.banco;
		expect(banco).toMatchObject({ banco: "Caixa", pix_tipo: "cpf_cnpj", pix: fakeMaria.cpf });
		expect(banco?.conta).not.toBe("123-4");
	});

	test("o texto das cláusulas é coberto e os ids ficam", () => {
		expect(anonimo.clausulas).toBe("O LOCADOR [nome] declara que [nome] é fiador.");
		expect(anonimo.imovel_id).toBe("i1");
	});
});

describe("anonimizarEnvio", () => {
	const envio = {
		nome: "Maria Aparecida dos Reis",
		cpf: "529.982.247-25",
		rg: "SSPPB12345",
		telefone: "(83) 98888-7777",
		email: "maria@provedor.com.br",
		profissao: "Professora",
		filiacao: "Antônio dos Reis e Luzia dos Reis",
		data_nascimento: "1980-03-04",
		endereco: { cep: "58000-000", logradouro: "Rua Treze de Maio", numero: "452" },
		conjuge: {
			nome: "Pedro Henrique Souza",
			cpf: "111.444.777-35",
			telefone: "(83) 97777-6666",
			email: "pedro@provedor.com.br",
		},
	};
	const idEnvio = "e0000000-0000-4000-8000-000000000001";

	test("a pessoa que já é um contato recebe os mesmos dados fictícios do contato", () => {
		const anonimo = anonimizarEnvio(envio, idEnvio, contexto);
		const contato = anonimizarContato(maria, contexto);
		expect(anonimo).toMatchObject({
			nome: contato.nome,
			rg: contato.rg,
			telefone: contato.telefone,
			email: contato.email,
			profissao: "Professora",
			endereco: envio.endereco,
		});
		// O mesmo CPF fictício do contato, no formato em que a ficha o trouxe.
		expect(anonimo).toMatchObject({ cpf: expect.stringMatching(/^\d{3}\.\d{3}\.\d{3}-\d{2}$/) });
		expect(
			String(Object.entries(anonimo ?? {}).find(([campo]) => campo === "cpf")?.[1]).replaceAll(
				/\D/g,
				"",
			),
		).toBe(contato.cpf);
	});

	test("quem não é contato vira um fictício estável, o cônjuge também, e a filiação é coberta", () => {
		const anonimo = anonimizarEnvio(envio, idEnvio, contexto);
		expect(anonimizarEnvio(envio, idEnvio, contexto)).toEqual(anonimo);
		expect(anonimo).toMatchObject({
			conjuge: {
				nome: expect.not.stringContaining("Pedro"),
				cpf: expect.not.stringContaining("111.444"),
				email: expect.stringMatching(/@example\.com$/),
			},
		});
		// O CPF fictício mantém o formato do real, com os dígitos verificadores certos.
		expect(anonimo).toMatchObject({
			conjuge: { cpf: expect.stringMatching(/^\d{3}\.\d{3}\.\d{3}-\d{2}$/) },
		});
		expect(isValidCpf(documentoFicticio(`envio:${idEnvio}:conjuge`, "11144477735"))).toBe(true);
		expect(JSON.stringify(anonimo)).not.toMatch(/Antônio|Luzia|Pedro|98888|provedor/);
	});

	test("a verificação não acha dado real depois de anonimizar o envio", () => {
		const bruto = [{ tabela: "cadastro_envios", linhas: [{ id: idEnvio, dados: envio }] }];
		const limpo = [
			{
				tabela: "cadastro_envios",
				linhas: [{ id: idEnvio, dados: anonimizarEnvio(envio, idEnvio, contexto) }],
			},
		];
		const reais = colherReais(bruto);
		expect(reais.nomes).toEqual(
			expect.arrayContaining(["pedro henrique souza", "maria aparecida dos reis"]),
		);
		expect(contarSobreviventes(reais, bruto).nomes).toBeGreaterThan(0);
		expect(contarSobreviventes(reais, limpo)).toEqual({ identificadores: 0, nomes: 0 });
	});
});

describe("anonimizarFicha", () => {
	test("proprietários viram fictícios (o do contato quando o nome é o mesmo) e a descrição é coberta", () => {
		const ficha = anonimizarFicha(
			{
				proprietario: "maria aparecida dos reis",
				proprietarios: ["Paulo Roberto Dias"],
				descricao: "Falar com Paulo Roberto Dias 83988887777",
				valor: 10,
			},
			"a1",
			contexto,
		) as Record<string, unknown>;
		expect(ficha.proprietario).toBe(anonimizarContato(maria, contexto).nome);
		expect(JSON.stringify(ficha)).not.toContain("Paulo");
		expect(ficha.descricao).toBe("Falar com [nome] [fone]");
		expect(ficha.valor).toBe(10);
	});
});

describe("usuários e links", () => {
	test("o usuário importado fica numerado, num domínio de exemplo, com o hash dado", () => {
		expect(anonimizarUsuario(2, "hash")).toEqual({
			nome: "Usuário importado 2",
			email: "importado-2@example.com",
			senha_hash: "hash",
			ativo: false,
		});
	});

	test("um link de WhatsApp é um telefone, e sai", () => {
		expect(semConversa("https://wa.me/5583988887777")).toBeNull();
		expect(semConversa("https://portal.example/imovel/1")).toBe("https://portal.example/imovel/1");
	});
});

describe("verificação", () => {
	const reais = colherReais([
		{ tabela: "contatos", linhas: [maria, joao] },
		{
			tabela: "contratos",
			linhas: [{ id: "k1", dados: { fiadores: [{ nome: "Pedro Henrique Souza" }] } }],
		},
		{
			tabela: "imoveis",
			linhas: [
				{
					id: "i1",
					descricao: "Ligar (81) 3222-1111",
					dados_complementares: { chave_nome: "Rita de Cássia" },
				},
			],
		},
		{
			tabela: "caracteristicas",
			linhas: [{ id: "f1", nome: "Piscina Aquecida", telefone: "83999990000" }],
		},
	]);

	test.each([
		["CPF com pontuação", "cpf 529.982.247-25"],
		["CPF só dígitos", "52998224725"],
		["celular com DDI", "+55 (83) 98888-7777"],
		["fixo do texto da fonte", "8132221111"],
		["e-mail em maiúsculas", "MARIA@provedor.com.br"],
	])("encontra %s", (_caso, texto) => {
		expect(
			contarSobreviventes(reais, [{ tabela: "contato_historico", linhas: [{ texto }] }]),
		).toEqual({ identificadores: 1, nomes: 0 });
	});

	test.each([
		["nome de contato, sem acento e em maiúsculas", "JOAO BATISTA LIMA"],
		["cônjuge", "José Carlos dos Reis"],
		["parte de contrato", "fiador Pedro Henrique Souza"],
		["quem guarda a chave", "rita de cassia"],
		["nome de contato", "Maria Aparecida dos Reis"],
	])("encontra %s", (_caso, texto) => {
		expect(
			contarSobreviventes(reais, [{ tabela: "imoveis", linhas: [{ descricao: texto }] }]).nomes,
		).toBe(1);
	});

	test("o que é da agência, ids, links e nomes de uma palavra não contam", () => {
		expect(
			contarSobreviventes(reais, [
				{
					tabela: "caracteristicas",
					linhas: [{ nome: "Piscina Aquecida", telefone: "83999990000" }],
				},
				{
					tabela: "imovel_fotos",
					linhas: [{ imovel_id: "52998224725", url: "https://media.example/83988887777.jpg" }],
				},
				{ tabela: "imoveis", linhas: [{ descricao: "Perto da Maria, 83999990000" }] },
			]),
		).toEqual({ identificadores: 0, nomes: 0 });
	});

	test("o resultado anonimizado não tem sobreviventes", () => {
		const contrato = anonimizarDadosContrato(
			{ fiadores: [{ nome: "Pedro Henrique Souza" }] },
			"k1",
			contexto,
		);
		expect(
			contarSobreviventes(reais, [
				{
					tabela: "contatos",
					linhas: [anonimizarContato(maria, contexto), anonimizarContato(joao, contexto)],
				},
				{ tabela: "contratos", linhas: [{ dados: contrato }] },
			]),
		).toEqual({ identificadores: 0, nomes: 0 });
	});
});

describe("exigirLocal", () => {
	test.each([
		"postgresql://postgres:x@localhost:5442/copia",
		"postgresql://postgres:x@127.0.0.1:5442/copia",
	])("aceita %s", (url) => {
		expect(exigirLocal(url)).toBe(url);
	});

	test("recusa um banco na nuvem, sem mostrar a senha", () => {
		const url = "postgresql://dono:segredo@ep-x.sa-east-1.aws.neon.tech/neondb";
		expect(() => exigirLocal(url)).toThrow(/ep-x\.sa-east-1\.aws\.neon\.tech não é local/);
		expect(() => exigirLocal(url)).not.toThrow(/segredo/);
	});
});

describe("descreverFalha", () => {
	test("de um erro do PostgreSQL mostra só o código, a tabela e a restrição, nunca o valor", () => {
		const erro = Object.assign(
			new Error('duplicate key value violates unique constraint "contato_chaves_pkey"'),
			{
				code: "23505",
				table: "contato_chaves",
				constraint: "contato_chaves_pkey",
				detail: "Key (tipo, valor)=(email, maria@provedor.com.br) already exists.",
			},
		);
		expect(descreverFalha(erro)).toBe(
			"Falha do PostgreSQL 23505 em contato_chaves (contato_chaves_pkey).",
		);
	});

	test("de um erro do próprio script mostra a mensagem", () => {
		expect(descreverFalha(new Error("Recusado: x"))).toBe("Recusado: x");
	});
});

describe("problemasDoDestino", () => {
	const certo = {
		url: "postgresql://dono:x@ep-x.aws.neon.tech/neondb",
		versao: 170_005,
		contatosReais: 0,
	};

	test("um destino Neon direto, PostgreSQL 16 ou mais, sem contatos reais, serve", () => {
		expect(problemasDoDestino(certo)).toEqual([]);
	});

	test.each([
		[{ versao: 150_004 }, /PostgreSQL 16/],
		[{ url: "postgresql://dono:x@ep-x-pooler.aws.neon.tech/neondb" }, /-pooler/],
		[{ url: "postgresql://postgres:x@localhost:5442/copia" }, /local/],
		[{ contatosReais: 3 }, /3 contato\(s\) com e-mail real/],
	])("recusa %o", (troca, mensagem) => {
		expect(problemasDoDestino({ ...certo, ...troca }).join(" ")).toMatch(mensagem);
	});
});

describe("sqlParaOServidor", () => {
	const sql = "SET statement_timeout = 0;\nSET transaction_timeout = 0;\nCREATE TABLE x ();\n";

	test("um servidor anterior ao 17 não recebe transaction_timeout", () => {
		expect(sqlParaOServidor(sql, 160_016)).toBe(
			"SET statement_timeout = 0;\n\nCREATE TABLE x ();\n",
		);
	});

	test("do 17 em diante o SQL fica igual", () => {
		expect(sqlParaOServidor(sql, 170_005)).toBe(sql);
	});
});
