import { expect, test } from "vitest";

import { separarNumero } from "../app/components/EnderecoCampos";
import {
	ajustarAgencia,
	ajustarConta,
	corpoContato,
	corpoTelefones,
	documentoExibicao,
	formatarCampo,
	mascaraTelefone,
	pixValido,
	recusaFoto,
	separarDocumentos,
	separarTelefone,
	telefoneExibicao,
	validarContato,
} from "../lib/contato";

test("telefone salvo é separado em país, DDI e número local", () => {
	expect(separarTelefone("+5583977773311")).toEqual({
		pais: "BR",
		ddi: "55",
		codigo: "55",
		numero: "83977773311",
	});
	expect(separarTelefone("+12025550100", "1")).toEqual({
		pais: "US",
		ddi: "1",
		codigo: "1",
		numero: "2025550100",
	});
	// Telefones antigos, sem DDI, são brasileiros.
	expect(separarTelefone("(83) 98888-1122")).toMatchObject({ pais: "BR", numero: "83988881122" });
	// O DDI 55 gravado sem o "+" não entra duas vezes no número.
	expect(separarTelefone("5583988881122")).toMatchObject({ pais: "BR", numero: "83988881122" });
	expect(separarTelefone("558332261188")).toMatchObject({ pais: "BR", numero: "8332261188" });
	expect(separarTelefone("55988881122")).toMatchObject({ pais: "BR", numero: "55988881122" });
	expect(separarTelefone("")).toEqual({ pais: "BR", ddi: "55", codigo: "55", numero: "" });
	// DDI sem país conhecido vira "outro"; os dígitos do número continuam completos.
	expect(separarTelefone("+999123456789")).toMatchObject({ pais: "outro", ddi: "outro" });
});

test("máscara brasileira com DDD; outros países só com dígitos", () => {
	expect(mascaraTelefone("83977773311", "55")).toBe("(83) 97777-3311");
	expect(mascaraTelefone("8332261188", "55")).toBe("(83) 3226-1188");
	expect(mascaraTelefone("839", "55")).toBe("(83) 9");
	expect(mascaraTelefone("8", "55")).toBe("8");
	expect(mascaraTelefone("(202) 555-0100", "1")).toBe("2025550100");
});

test("telefones do formulário vão à API com DDI e só dígitos, sem linhas vazias", () => {
	expect(
		corpoTelefones([
			{ pais: "BR", ddi: "55", codigo: "55", numero: "(83) 97777-3311" },
			{ pais: "BR", ddi: "55", codigo: "", numero: " " },
			{ pais: "outro", ddi: "outro", codigo: "999", numero: "123 456" },
		]),
	).toEqual([
		{ ddi: "55", numero: "+5583977773311" },
		{ ddi: "999", numero: "+999123456" },
	]);
	// Telefone reaberto com DDI desconhecido: o número já traz o código; sem DDI vazio (a API o rejeitaria).
	expect(corpoTelefones([separarTelefone("+999123456789")])).toEqual([{ numero: "+999123456789" }]);
});

test("documentos e chaves Pix são formatados enquanto se digita", () => {
	expect(formatarCampo("12345678901", "cpf")).toBe("123.456.789-01");
	expect(formatarCampo("12345678000199", "cnpj")).toBe("12.345.678/0001-99");
	expect(formatarCampo("83999990000", "celular")).toBe("(83) 99999-0000");
	expect(formatarCampo("5583999990000", "celular")).toBe("+55 (83) 99999-0000");
	expect(formatarCampo(" a b@c.d ", "email")).toBe("ab@c.d");
	expect(formatarCampo("MG-12.345.678x", "rg")).toBe("12345678X");
	expect(formatarCampo("12X345", "rg")).toBe("12345");
	expect(formatarCampo("123456789012345", "rg")).toBe("12345678901234");
	expect(formatarCampo("58039000", "cep")).toBe("58039-000");
	expect(formatarCampo("580390001", "cep")).toBe("58039-000");
	expect(formatarCampo("p1b ", "uf")).toBe("PB");
	expect(formatarCampo("Professora 2", "palavras")).toBe("Professora ");
	expect(formatarCampo("123e4567e89b12d3a456426614174000", "aleatoria")).toBe(
		"123e4567-e89b-12d3-a456-426614174000",
	);
	expect(formatarCampo("Livre", "nome")).toBe("Livre");
});

test("chave Pix é conferida conforme o tipo escolhido", () => {
	expect(pixValido("cpf", "123.456.789-01")).toBe(true);
	expect(pixValido("cpf", "123")).toBe(false);
	expect(pixValido("cnpj", "12.345.678/0001-99")).toBe(true);
	expect(pixValido("email", "a@b.co")).toBe(true);
	expect(pixValido("email", "a@b")).toBe(false);
	expect(pixValido("celular", "(83) 99999-0000")).toBe(true);
	expect(pixValido("celular", "999")).toBe(false);
	expect(pixValido("aleatoria", "123e4567-e89b-12d3-a456-426614174000")).toBe(true);
	expect(pixValido("aleatoria", "123e4567")).toBe(false);
});

test("agência de cinco dígitos e conta sem separador recebem o hífen do dígito", () => {
	expect(ajustarAgencia("12345")).toBe("1234-5");
	expect(ajustarAgencia("1234")).toBe("1234");
	expect(ajustarAgencia("1234-5")).toBe("1234-5");
	expect(ajustarConta("123456")).toBe("12345-6");
	expect(ajustarConta("0012345")).toBe("001234-5");
	expect(ajustarConta("12345-6")).toBe("12345-6");
	expect(ajustarConta("1")).toBe("1");
	expect(ajustarConta("12.345")).toBe("12.345");
});

test("telefone brasileiro é exibido com DDI e DDD; os demais como foram salvos", () => {
	expect(telefoneExibicao("+5583977773311")).toBe("+55 (83) 97777-3311");
	expect(telefoneExibicao("(83) 3226-1188")).toBe("+55 (83) 3226-1188");
	expect(telefoneExibicao("+12025550100")).toBe("+12025550100");
	expect(telefoneExibicao(null)).toBeNull();
});

test("validação do formulário aponta cada campo com problema", () => {
	const valido = {
		nome: "Ana Souza",
		tipo_pessoa: "fisica" as const,
		email: "ana@teste.example",
		cpf: "123.456.789-09",
		rg: "12.345-X",
		dados_bancarios: { pix_tipo: "email", pix: "ana@teste.example" },
	};
	const telefones = [{ pais: "BR", ddi: "55", codigo: "55", numero: "83977773311" }];
	expect(validarContato(valido, telefones)).toEqual({});
	expect(
		Object.keys(
			validarContato(
				{
					...valido,
					nome: "A",
					email: "ana@",
					cpf: "123",
					rg: "!",
					dados_bancarios: { pix_tipo: "cpf", pix: "1" },
				},
				[{ pais: "BR", ddi: "55", codigo: "55", numero: "8399" }],
			),
		).sort(),
	).toEqual(["cpf", "email", "nome", "pix", "rg", "telefone0"]);
	// Sem tipo escolhido, a chave Pix segue o tipo de pessoa.
	expect(
		validarContato(
			{ ...valido, tipo_pessoa: "juridica", cpf: null, dados_bancarios: { pix: "123.456.789-01" } },
			telefones,
		),
	).toHaveProperty("pix");
});

test("logradouro e número são separados pela última vírgula", () => {
	expect(separarNumero("Avenida São Pedro, 507")).toEqual({
		logradouro: "Avenida São Pedro",
		numero: "507",
	});
	expect(separarNumero("Rua sem número")).toEqual({ logradouro: "Rua sem número", numero: "" });
	expect(separarNumero("Rua 1, 20 A")).toEqual({ logradouro: "Rua 1", numero: "20 A" });
});

const formulario = {
	nome: "Ana Souza",
	email: "",
	tipo_pessoa: "fisica" as const,
	sexo: "",
	cpf: "123.456.789-01",
	cnpj: "",
	rg: "",
	orgao_expedidor: "SSP/PB",
	nacionalidade: "Brasileira",
	estado_civil: "",
	profissao: "Professora",
	endereco: { cidade: "João Pessoa" },
	dados_bancarios: { conta: "123-4" },
	privado: true,
	acesso_usuarios: ["u1"],
	bloqueados: ["u2"],
};
const fones = [
	{ pais: "BR", ddi: "55", codigo: "55", numero: "83977773311" },
	{ pais: "BR", ddi: "55", codigo: "55", numero: "8332261188" },
];

test("formulário completo envia telefones, endereço, banco e acesso; privado ignora bloqueios", () => {
	expect(corpoContato(formulario, fones, { compacto: false, gerenciar: true })).toEqual({
		nome: "Ana Souza",
		email: null,
		tipo_pessoa: "fisica",
		telefones: [
			{ ddi: "55", numero: "+5583977773311" },
			{ ddi: "55", numero: "+558332261188" },
		],
		cpf: "123.456.789-01",
		cnpj: null,
		rg: null,
		// Sem RG, o órgão expedidor não tem a que se referir.
		orgao_expedidor: null,
		nacionalidade: "Brasileira",
		estado_civil: null,
		profissao: "Professora",
		sexo: null,
		endereco: { cidade: "João Pessoa" },
		dados_bancarios: { conta: "123-4", tipo: "corrente", pix_tipo: "cpf" },
		privado: true,
		acesso_usuarios: ["u1"],
		bloqueados: [],
	});
	expect(
		corpoContato({ ...formulario, rg: "123456" }, fones, { compacto: false, gerenciar: true }),
	).toMatchObject({ rg: "123456", orgao_expedidor: "SSP/PB" });
	// Quem não gerencia o acesso não envia banco nem listas (a API recusaria a alteração).
	const corpo = corpoContato(formulario, fones, { compacto: false, gerenciar: false });
	for (const campo of ["dados_bancarios", "privado", "acesso_usuarios", "bloqueados"])
		expect(corpo).not.toHaveProperty(campo);
});

test("editor compacto envia só o telefone principal e preserva os adicionais do contato", () => {
	const corpo = corpoContato(formulario, fones.slice(0, 1), { compacto: true, gerenciar: true });
	expect(corpo).toEqual({
		nome: "Ana Souza",
		email: null,
		tipo_pessoa: "fisica",
		telefone: "+5583977773311",
	});
	expect(
		corpoContato(formulario, [{ ...fones[0], numero: "" }], { compacto: true, gerenciar: true }),
	).toHaveProperty("telefone", null);
});

test("CPF e CNPJ completos são exibidos com a pontuação, gravados com ou sem ela", () => {
	expect(documentoExibicao("52998224725", "cpf")).toBe("529.982.247-25");
	expect(documentoExibicao("529.982.247-25", "cpf")).toBe("529.982.247-25");
	expect(documentoExibicao("11222333000181", "cnpj")).toBe("11.222.333/0001-81");
	expect(documentoExibicao("11.222.333/0001-81", "cnpj")).toBe("11.222.333/0001-81");
	expect(documentoExibicao("12abc34501de35", "cnpj")).toBe("12.ABC.345/01DE-35");
});

test("documento fora do tamanho ou do padrão é exibido como foi gravado", () => {
	for (const valor of ["5299822472", "529982247250", "52998224725 (antigo)", "isento"])
		expect(documentoExibicao(valor, "cpf")).toBe(valor);
	for (const valor of ["1122233300018", "112223330001810", "11222333000181 / filial"])
		expect(documentoExibicao(valor, "cnpj")).toBe(valor);
	expect(documentoExibicao(null, "cpf")).toBeNull();
	expect(documentoExibicao(undefined, "cnpj")).toBeUndefined();
});

test("CPF, telefone e CEP só são conferidos quando mudam", () => {
	const gravado = {
		cpf: "11111111111",
		telefone: "(00) 0000-0000",
		endereco: { cep: "123" },
	};
	const dados = { nome: "Ana Souza", cpf: "111.111.111-11", endereco: { cep: "123" } };
	const antigo = [separarTelefone(gravado.telefone)];
	expect(validarContato(dados, antigo, gravado)).toEqual({});
	expect(Object.keys(validarContato(dados, antigo)).sort()).toEqual(["cep", "cpf", "telefone0"]);
	const outro = [...antigo, separarTelefone("+550099999999")];
	expect(Object.keys(validarContato(dados, outro, gravado))).toEqual(["telefone1"]);
});

test("a foto original pode passar de 2 MB; o formato e um teto para abrir continuam", () => {
	expect(recusaFoto({ type: "image/jpeg", size: 12 * 1024 * 1024 })).toBeNull();
	expect(recusaFoto({ type: "image/heic", size: 10 })).toBe("Foto: use JPEG, PNG ou WebP.");
	expect(recusaFoto({ type: "image/png", size: 25 * 1024 * 1024 + 1 })).toBe(
		"Foto: escolha um arquivo de até 25 MB.",
	);
});

test("documentos: os aceitos seguem e cada recusado leva o nome e o motivo", () => {
	const arquivo = (name: string, type: string, size = 1) => ({ name, type, size });
	const escolhidos = [
		arquivo("rg.png", "image/png"),
		arquivo("contrato.docx", "application/msword"),
		arquivo("escritura.pdf", "application/pdf", 10 * 1024 * 1024 + 1),
		arquivo("renda.pdf", "application/pdf"),
	];
	const { aceitos, recusados } = separarDocumentos(escolhidos, 49);
	expect(aceitos.map((aceito) => aceito.name)).toEqual(["rg.png"]);
	expect(recusados).toEqual([
		{ nome: "contrato.docx", motivo: "formato não aceito (use PDF, JPEG, PNG ou WebP)" },
		{ nome: "escritura.pdf", motivo: "maior que 10 MB" },
		{ nome: "renda.pdf", motivo: "passa do limite de 50 arquivos" },
	]);
});
