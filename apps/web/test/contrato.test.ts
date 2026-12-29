import { expect, test } from "vitest";

import {
	dataBR,
	dataISO,
	estadoCivilValor,
	explicacaoDoIndice,
	indiceEscolhido,
	mascaraCPF,
	mascaraData,
	moeda,
	pessoaDoContato,
	pessoaVazia,
	somarMeses,
	validarLocacao,
	valorMoeda,
} from "../lib/contrato";

test("datas brasileiras: máscara, conversão, ano bissexto e prazo padrão", () => {
	expect(mascaraData("22052025")).toBe("22/05/2025");
	expect(dataISO("31/02/2025")).toBe("");
	expect(dataISO("29/02/2024")).toBe("2024-02-29");
	expect(dataISO("22/05/1800")).toBe("");
	expect(dataBR("2025-05-22")).toBe("22/05/2025");
	expect(dataBR("")).toBe("");
	expect(somarMeses("2025-05-22", 12)).toBe("2026-05-22");
	expect(somarMeses("2024-02-29", 12)).toBe("2025-02-28");
	expect(somarMeses("2025-01-31", 1)).toBe("2025-02-28");
});

test("valores em reais: o campo guarda texto decimal e mostra a moeda", () => {
	expect(valorMoeda("R$ 1.000,00")).toBe("1000.00");
	expect(valorMoeda("5")).toBe("0.05");
	expect(valorMoeda("")).toBe("");
	expect(moeda("1500.5")).toBe("R$ 1.500,50");
	expect(moeda("")).toBe("");
	expect(mascaraCPF("1234")).toBe("123.4");
	expect(mascaraCPF("12345678901")).toBe("123.456.789-01");
});

test("estado civil é reconhecido pelo texto salvo", () => {
	for (const [valor, esperado] of [
		["Viúva", "viuvo"],
		["Solteira", "solteiro"],
		["CASADO", "casado"],
		["União estável", "uniao_estavel"],
		["outro", ""],
	] as const)
		expect(estadoCivilValor(valor), valor).toBe(esperado);
});

test("participante preenchido a partir do contato", () => {
	const pessoa = pessoaDoContato({
		id: "7d0f3f5e-8c1a-4c2b-9a39-3f4f6f1d2b10",
		nome: "Ana",
		tipo_pessoa: "fisica",
		sexo: "feminino",
		cpf: "12345678901",
		telefone: "+5583977773311",
		nacionalidade: "",
		estado_civil: "Casada",
		endereco: { logradouro: "Rua A", numero: "10", cidade: "João Pessoa" },
	});
	expect(pessoa).toMatchObject({
		contato_id: "7d0f3f5e-8c1a-4c2b-9a39-3f4f6f1d2b10",
		tratamento: "feminino",
		nacionalidade: "Brasileira",
		estado_civil: "casado",
		telefone: "(83) 97777-3311",
		endereco: "Rua A, 10, João Pessoa",
	});
	expect(pessoaDoContato({ id: "x", nome: "Empresa", tipo_pessoa: "juridica" }).tratamento).toBe(
		"feminino",
	);
});

/**
 * Locação completa, que valida sem erros.
 *
 * @returns Os dados do formulário.
 */
function completo() {
	const criarPessoa = (nome: string, cpf: string, id: string) => ({
		...pessoaVazia(),
		contato_id: id,
		nome,
		cpf,
		tratamento: "feminino" as const,
		nacionalidade: "Brasileira",
		estado_civil: "casado",
		profissao: "Professora",
		endereco: "Rua A, 1",
	});
	return {
		imovel_id: "7d0f3f5e-8c1a-4c2b-9a39-3f4f6f1d2b10",
		garantia: "caucao" as const,
		endereco_imovel: "Rua A, 1",
		cidade_assinatura: "João Pessoa",
		pagamento: "pix",
		indice_reajuste: "IGP-M",
		inicio: "2026-10-10",
		fim: "2027-10-10",
		vencimento: "2026-11-10",
		assinatura: "2026-10-10",
		aluguel: "1500.00",
		condominio: "",
		condominio_incluso: true,
		garantia_valor: "3000.00",
		clausula_garantia: "Cláusula",
		locadores: [criarPessoa("Ana", "52998224725", "00000000-0000-4000-8000-000000000001")],
		locatarios: [criarPessoa("Bia", "11144477735", "00000000-0000-4000-8000-000000000002")],
		fiadores: [],
		testemunhas: [],
	};
}

test("validação da locação aponta cada campo, antes de enviar", () => {
	expect(validarLocacao(completo())).toEqual({});
	const dados = completo();
	// Sem garantia a mensagem é a de escolher; a da cláusula só vale depois de escolher.
	expect(validarLocacao({ ...dados, garantia: "", clausula_garantia: "" }).garantia).toMatch(
		/^Garantia/,
	);
	expect(validarLocacao({ ...dados, clausula_garantia: "" }).garantia).toMatch(/cláusula/);
	expect(validarLocacao({ ...dados, fim: "2026-10-09" })).toHaveProperty("fim");
	expect(validarLocacao({ ...dados, vencimento: "2028-01-01" })).toHaveProperty("vencimento");
	expect(validarLocacao({ ...dados, aluguel: "" })).toHaveProperty("aluguel");
	expect(validarLocacao({ ...dados, condominio_incluso: false })).toHaveProperty("condominio");
	expect(validarLocacao({ ...dados, garantia_valor: "" })).toHaveProperty("garantia_valor");
	expect(validarLocacao({ ...dados, locatarios: [] })).toHaveProperty("locatarios");
	expect(validarLocacao({ ...dados, garantia: "fiador" })).toHaveProperty("fiadores");
	const repetida = validarLocacao({ ...dados, locatarios: dados.locadores });
	expect(repetida).toHaveProperty(["locatarios.0.nome"]);
	const semProfissao = completo();
	semProfissao.locadores = semProfissao.locadores.map((pessoa) => ({ ...pessoa, profissao: "" }));
	expect(validarLocacao(semProfissao)).toHaveProperty(
		["locadores.0.profissao"],
		"Complete profissão de Ana.",
	);
	const semDocumentos = completo();
	semDocumentos.locadores = semDocumentos.locadores.map((pessoa) => ({
		...pessoa,
		cpf: "",
		endereco: "",
		estado_civil: "",
	}));
	expect(validarLocacao(semDocumentos)).toEqual({
		"locadores.0.cpf": "Complete CPF de Ana.",
		"locadores.0.endereco": "Complete endereço de Ana.",
		"locadores.0.estado_civil": "Complete estado civil de Ana.",
	});
});

test("o endereço do cônjuge não é pedido: o documento usa o do casal", () => {
	const dados = completo();
	const locadores = dados.locadores.map((locadora) => ({
		...locadora,
		conjuge: { ...locadora, nome: "Par", contato_id: null, cpf: "390.533.447-05", endereco: "" },
	}));
	expect(validarLocacao({ ...dados, locadores })).toEqual({});
});

test("número errado é apontado no campo da pessoa; o que já estava salvo continua aceito", () => {
	const dados = completo();
	const antigo = {
		...dados,
		locadores: dados.locadores.map((pessoa) => ({ ...pessoa, cpf: "529.982.247-24" })),
		testemunhas: [{ nome: "Duda", cpf: "123" }],
	};
	expect(validarLocacao(antigo)).toEqual({
		"locadores.0.cpf": "Ana: CPF inválido. Confira os números.",
		"testemunhas.0.cpf": "Duda: CPF inválido. Confira os números.",
	});
	expect(validarLocacao(antigo, false, antigo)).toEqual({});
});

test("só “Todos” explica o que o contrato vai dizer sobre o reajuste", () => {
	expect(explicacaoDoIndice("Todos")).toBe(
		"O contrato aceitará qualquer índice (IGPM, IGP, IPC etc.) ou a livre negociação pelo preço de mercado.",
	);
	for (const indice of ["IGP-M", "IPCA", "INPC", "IGP-DI", ""])
		expect(explicacaoDoIndice(indice)).toBeNull();
});

test("um índice que não existe mais precisa ser escolhido de novo", () => {
	expect(indiceEscolhido("Sem reajuste")).toBe("");
	expect(indiceEscolhido("Todos")).toBe("Todos");
	expect(indiceEscolhido("IPCA")).toBe("IPCA");
});
