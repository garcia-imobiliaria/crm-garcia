import { expect, test } from "vitest";

import { ehCasado, exigeConjuge, resolverConflitos, validarEnvio } from "../../src/cadastro/regras";

import type { RegistrationDraftData } from "@crm/shared";

const endereco = {
	cep: "58000-000",
	logradouro: "Rua A",
	numero: "1",
	bairro: "Centro",
	cidade: "João Pessoa",
	estado: "PB",
};

const pessoa: RegistrationDraftData = {
	nome: "Ana Souza",
	cpf: "123.456.789-09",
	rg: "1234567",
	sexo: "feminino",
	nacionalidade: "Brasileiro(a)",
	estado_civil: "Solteiro(a)",
	profissao: "Professora",
	telefone: "83999990000",
	email: "ana@teste.example",
	endereco,
};

const documentosDaPessoa = (quem: "principal" | "conjuge") =>
	["identidade", "residencia", "renda_ir"].map((tipo) => ({ pessoa: quem, tipo }));

test("só casado e união estável exigem o cônjuge; a certidão é só de casado", () => {
	expect(exigeConjuge("Casado(a)")).toBe(true);
	expect(exigeConjuge("casada")).toBe(true);
	expect(exigeConjuge("União estável")).toBe(true);
	expect(exigeConjuge("uniao estavel")).toBe(true);
	expect(exigeConjuge("Solteiro(a)")).toBe(false);
	expect(exigeConjuge("Divorciado(a)")).toBe(false);
	expect(exigeConjuge(undefined)).toBe(false);
	expect(ehCasado("Casado(a)")).toBe(true);
	expect(ehCasado("União estável")).toBe(false);
});

test("uma ficha completa de solteiro não tem pendências", () => {
	expect(validarEnvio(pessoa, documentosDaPessoa("principal"))).toEqual({});
});

test("aponta cada campo e documento que falta, com o caminho do campo", () => {
	const campos = validarEnvio(
		{ ...pessoa, cpf: undefined, email: "invalido", endereco: { ...endereco, bairro: "" } },
		[{ pessoa: "principal", tipo: "identidade" }],
	);
	expect(campos).toMatchObject({
		"cpf": "Informe o CPF ou o CNPJ.",
		"email": "Informe um e-mail válido.",
		"endereco.bairro": "Preenchimento obrigatório.",
		"documento.residencia": "Anexe este documento obrigatório.",
		"documento.renda_ir": "Anexe este documento obrigatório.",
	});
	expect(validarEnvio({}, []).nome).toBe("Preenchimento obrigatório.");
});

test("RG ou CNH só tem números, com a quantidade certa e no máximo um X no fim", () => {
	const pendencia = (documento: string) =>
		validarEnvio({ ...pessoa, rg: documento }, documentosDaPessoa("principal")).rg;
	for (const aceito of ["1.234.567", "12345", "12.345.678-X", "12345678901"])
		expect(pendencia(aceito), aceito).toBeUndefined();
	for (const recusado of ["1234", "ABCDEFG", "12X45678", "123456789012345"])
		expect(pendencia(recusado), recusado).toBe(
			"Informe um RG ou CNH só com números (de 5 a 14 dígitos).",
		);
});

test("profissão e nacionalidade não aceitam números", () => {
	expect(
		validarEnvio(
			{ ...pessoa, profissao: "Professora 2", nacionalidade: "Brasileira1" },
			documentosDaPessoa("principal"),
		),
	).toEqual({
		profissao: "Este campo não aceita números.",
		nacionalidade: "Este campo não aceita números.",
	});
});

test("o endereço pede CEP com 8 dígitos e a sigla de um estado", () => {
	const pendencias = (cep: string, estado: string) =>
		validarEnvio(
			{ ...pessoa, endereco: { ...endereco, cep, estado } },
			documentosDaPessoa("principal"),
		);
	expect(pendencias("58039-000", "PB")).toEqual({});
	expect(pendencias("58039000", "pb")).toEqual({});
	expect(pendencias("5803", "Paraíba")).toEqual({
		"endereco.cep": "Informe um CEP com 8 dígitos.",
		"endereco.estado": "Informe a sigla do estado, como PB.",
	});
	expect(pendencias("58039-000", "XX")).toHaveProperty(["endereco.estado"]);
});

test("um CPF incompleto é apontado mesmo com outros campos por preencher", () => {
	expect(validarEnvio({ cpf: "123" }, []).cpf).toBe("CPF inválido. Confira os números.");
});

test("casado exige o cônjuge, os documentos dele e a certidão de casamento", () => {
	const casado = { ...pessoa, estado_civil: "Casado(a)" };
	expect(validarEnvio(casado, documentosDaPessoa("principal"))).toMatchObject({
		"conjuge.nome": "Preenchimento obrigatório.",
		"documento.certidao_casamento": "Anexe a certidão de casamento.",
		"documento.conjuge.identidade": "Anexe este documento obrigatório.",
	});
	const completo = validarEnvio(
		{ ...casado, conjuge: { ...pessoa, nome: "Beto", cpf: "98765432100" } },
		[
			...documentosDaPessoa("principal"),
			...documentosDaPessoa("conjuge"),
			{ pessoa: "principal", tipo: "certidao_casamento" },
		],
	);
	expect(completo).toEqual({});
});

test("união estável exige o cônjuge mas não a certidão; a certidão de quem não é casado é recusada", () => {
	const uniao = { ...pessoa, estado_civil: "União estável", conjuge: { ...pessoa, nome: "Beto" } };
	const documentos = [...documentosDaPessoa("principal"), ...documentosDaPessoa("conjuge")];
	expect(validarEnvio(uniao, documentos)).toEqual({});
	expect(
		validarEnvio(uniao, [...documentos, { pessoa: "principal", tipo: "certidao_casamento" }]),
	).toEqual({
		"documento.certidao_casamento": "A certidão de casamento é só para quem é casado(a).",
	});
});

const contato = {
	nome: "Ana Souza",
	telefone: "83999990000",
	email: "ana@teste.example",
	rg: null,
	profissao: "Médica",
	endereco: { cidade: "Recife", cep: "50000-000" },
};
const novos: RegistrationDraftData = {
	nome: " ana souza ",
	telefone: "83988887777",
	email: "ana@teste.example",
	rg: "1234567",
	profissao: "Professora",
	endereco: { cidade: "João Pessoa", cep: "50000-000", bairro: "Centro" },
};

test("conflitos: só os campos que o contato já tem e que diferem, sem contar maiúsculas e espaços", () => {
	expect(resolverConflitos(novos, contato).pendencias).toEqual([
		"telefone",
		"profissao",
		"endereco.cidade",
	]);
});

test("a escolha de cada valor resolve o conflito; um valor que não é nenhum dos dois não vale", () => {
	const escolhas: RegistrationDraftData = {
		telefone: "83999990000",
		profissao: "Professora",
		endereco: { cidade: "Recife" },
	};
	const resolvido = resolverConflitos(novos, contato, escolhas);
	expect(resolvido.pendencias).toEqual([]);
	// O que o contato tem e a ficha repete fica; o que o contato não tem vem da ficha.
	expect(resolvido.dados).toEqual({
		nome: "Ana Souza",
		telefone: "83999990000",
		email: "ana@teste.example",
		rg: "1234567",
		profissao: "Professora",
		endereco: { cidade: "Recife", cep: "50000-000", bairro: "Centro" },
	});
	expect(
		resolverConflitos(novos, contato, { ...escolhas, telefone: "83911112222" }).pendencias,
	).toEqual(["telefone"]);
});

test("sem contato existente, os dados da ficha são gravados como vieram", () => {
	const resolvido = resolverConflitos(novos, undefined);
	expect(resolvido.pendencias).toEqual([]);
	expect(resolvido.dados).toMatchObject({ telefone: "83988887777", profissao: "Professora" });
});
