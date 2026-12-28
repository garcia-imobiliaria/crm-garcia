import fs from "node:fs";

import JSZip from "jszip";
import { expect, test } from "vitest";

import {
	agreementDetailResponse,
	agreementDocumentResponse,
	agreementListResponse,
	agreementSettingsResponse,
	agreementWriteResponse,
	contactDetailResponse,
	contactListResponse,
	contactSpouseResponse,
	contactWriteResponse,
	createdIdResponse,
	failureEnvelope,
	formOptionsResponse,
	ownedPropertyResponse,
	PERFIS,
} from "@crm/shared";
import { checked, faker, cpf as gerarCpf, parsed, presente, rawData } from "@crm/testing";

import { como, db, novoImovel, objetoDe, objetoExiste, stack } from "../support/stack";

import type { AgreementSettings, Perfil } from "@crm/shared";
import type { Session } from "@crm/testing";

const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const inexistente = "00000000-0000-4000-8000-000000000000";

/**
 * Creates a contact as the given session.
 *
 * @param sessao - Session that creates it.
 * @param nome - Contact name.
 *
 * @returns The created contact.
 */
async function contato(sessao: Session, nome: string) {
	return checked(await sessao.post("/api/contatos", { nome }), 201, contactWriteResponse).dados;
}

/**
 * Party of a generated agreement linked to a contact, fully qualified.
 *
 * @param contato - Contact.
 * @param c.id - Contact id.
 * @param c.nome - Contact name.
 * @param extra - Fields that replace the defaults.
 *
 * @returns The party.
 */
function parte(contato: { id: string; nome: string }, extra: Record<string, unknown> = {}) {
	return {
		contato_id: contato.id,
		nome: contato.nome,
		tipo_pessoa: "fisica",
		tratamento: "feminino",
		cpf: gerarCpf(),
		rg: "",
		orgao_expedidor: "",
		cnpj: "",
		representante: "",
		nacionalidade: "Brasileira",
		estado_civil: "casada",
		profissao: "Professora",
		telefone: "",
		email: "",
		endereco: "Rua Teste, 20",
		conjuge: null,
		...extra,
	};
}

/**
 * Current agreement settings.
 *
 * @returns Settings and version.
 */
async function configuracao(): Promise<AgreementSettings> {
	return checked(
		await como("gerente").get("/api/contratos/configuracao"),
		200,
		agreementSettingsResponse,
	).dados;
}

/**
 * Complete rental (caução) on a new property with three new contacts.
 *
 * @param sessao - Session that owns property and contacts.
 * @param nome - Prefix of the names, unique per test.
 *
 * @returns The data to send and the contacts.
 */
async function locacao(sessao: Session, nome: string) {
	const configuracaoPadrao = await configuracao();
	// Apartamento com quartos e suíte: a vistoria tem modelo para ele.
	const imovel = await novoImovel(sessao, {
		tipo_imovel: "apartamento",
		quartos: 3,
		suites: 1,
		banheiros: 2,
	});
	const [locadora, locataria] = [
		await contato(sessao, `${nome} locadora`),
		await contato(sessao, `${nome} locatária`),
	];
	return {
		imovel,
		contatos: [locadora, locataria] as const,
		dados: {
			modalidade: "locacao",
			imovel_id: imovel.id,
			titulo: `${nome} contrato`,
			garantia: "caucao",
			locadores: [parte(locadora)],
			locatarios: [parte(locataria)],
			fiadores: [],
			testemunhas: [],
			endereco_imovel: "Rua Exemplo, 100, João Pessoa, PB",
			descricao_imovel: "",
			uso: "Residencial",
			encargos: "",
			pagamento: "pix",
			indice_reajuste: "IGP-M",
			garantia_descricao: "Depósito em conta",
			garantia_valor: "3000.00",
			clausula_garantia: configuracaoPadrao.dados.clausula_caucao,
			clausulas: "",
			cidade_assinatura: "João Pessoa",
			inicio: "2026-10-10",
			fim: "2027-10-10",
			assinatura: "2026-10-10",
			vencimento: "2026-11-10",
			aluguel: "1500.00",
			condominio: "200.00",
			condominio_incluso: false,
			agua_inclusa: false,
			gas_incluso: false,
			padroes: { multa_atraso: "", juros_mensal: "", multa_rescisao: "" },
			configuracao_versao: configuracaoPadrao.versao,
		},
	};
}

/**
 * Text of one part of an Office package.
 *
 * @param zip - Opened package.
 * @param nome - Part path, such as `word/document.xml`.
 *
 * @returns The part's text.
 */
async function lerParte(zip: JSZip, nome: string): Promise<string> {
	const parte = zip.file(nome);
	if (!parte) throw new Error(`Parte ${nome} ausente.`);
	return parte.async("string");
}

/**
 * Sends a file to an agreement the way the panel does.
 *
 * @param sessao - Session that sends it.
 * @param id - Agreement id.
 * @param conteudo - File content.
 * @param mime - MIME type.
 *
 * @returns The response.
 */
function anexar(sessao: Session, id: string, conteudo: Uint8Array, mime = "application/pdf") {
	return sessao.request("POST", `/api/contratos/${id}/documentos`, {
		body: conteudo,
		contentType: mime,
		headers: { "X-File-Name": encodeURIComponent("Contrato assinado.pdf") },
	});
}

const pdf = () => new TextEncoder().encode("%PDF-1.4\n%%EOF\n");

test("locação: cria, completa os contatos, versiona e recusa versão desatualizada", async () => {
	const gerente = como("gerente");
	const { dados, contatos, imovel } = await locacao(gerente, "Versões QA");
	const criado = checked(
		await gerente.post("/api/contratos", { dados }),
		201,
		agreementWriteResponse,
	).dados;
	expect(criado).toMatchObject({ versao: 1, titulo: "Versões QA contrato", pendencias: [] });

	// Só os dados vazios do contato são completados, e isso entra no histórico.
	const locadora = checked(
		await gerente.get(`/api/contatos/${contatos[0].id}`),
		200,
		contactDetailResponse,
	).dados;
	expect(locadora).toMatchObject({
		profissao: "Professora",
		nacionalidade: "Brasileira",
		sexo: "feminino",
	});
	expect(locadora.historico.map((evento) => evento.texto)).toContainEqual(
		expect.stringContaining("Dados ausentes completados no contrato"),
	);

	const editado = checked(
		await gerente.put(`/api/contratos/${criado.id}`, {
			dados: { ...dados, titulo: "Versão nova" },
			versao: 1,
		}),
		200,
		agreementWriteResponse,
	).dados;
	expect(editado.versao).toBe(2);
	const antiga = await gerente.put(`/api/contratos/${criado.id}`, { dados, versao: 1 });
	expect(antiga.status).toBe(409);
	parsed(antiga, failureEnvelope);
	expect((await gerente.put(`/api/contratos/${criado.id}`, { dados })).status).toBe(400);

	const detalhe = checked(
		await gerente.get(`/api/contratos/${criado.id}`),
		200,
		agreementDetailResponse,
	).dados;
	expect(detalhe.versoes.map((versao) => versao.versao)).toEqual([2, 1]);
	expect(detalhe).toMatchObject({ titulo: "Versão nova", pode_baixar: true, documentos: [] });

	const lista = checked(
		await gerente.get("/api/contratos?modalidade=locacao"),
		200,
		agreementListResponse,
	).dados;
	expect(lista.find((item) => item.id === criado.id)).toMatchObject({
		modalidade: "locacao",
		valor: "1500.00",
		locadores: [contatos[0].nome],
		externo: false,
		documento: null,
	});
	expect(
		checked(
			await gerente.get("/api/contratos?modalidade=venda"),
			200,
			agreementListResponse,
		).dados.some((item) => item.id === criado.id),
	).toBe(false);
	expect((await gerente.get("/api/contratos?modalidade=outra")).status).toBe(400);
	const opcoes = checked(await gerente.get("/api/opcoes-cadastro"), 200, formOptionsResponse);
	expect(opcoes.imoveis.find((item) => item.id === imovel.id)?.possui_contrato).toBe(true);
});

test("locação salva com “Sem reajuste” continua abrindo e baixando, mas uma nova versão exige um índice", async () => {
	const gerente = como("gerente");
	const { dados } = await locacao(gerente, "Índice antigo QA");
	const semReajuste = { ...dados, indice_reajuste: "Sem reajuste" };
	const recusado = await gerente.post("/api/contratos", { dados: semReajuste });
	expect(recusado.status).toBe(400);
	expect(recusado.text).toContain("Selecione o índice.");

	const { id } = checked(
		await gerente.post("/api/contratos", { dados }),
		201,
		agreementWriteResponse,
	).dados;
	// Como ficou gravado antes de a opção sair.
	for (const [tabela, chave] of [
		["contratos", "id"],
		["contrato_versoes", "contrato_id"],
	])
		await db.query(
			`UPDATE ${tabela} SET dados = jsonb_set(dados, '{indice_reajuste}', '"Sem reajuste"') WHERE ${chave} = $1`,
			[id],
		);
	const detalhe = checked(
		await gerente.get(`/api/contratos/${id}`),
		200,
		agreementDetailResponse,
	).dados;
	expect(detalhe.dados).toMatchObject({ indice_reajuste: "Sem reajuste" });
	expect((await gerente.get(`/api/contratos/${id}/baixar/docx`)).status).toBe(200);
	expect(
		(await gerente.put(`/api/contratos/${id}`, { dados: semReajuste, versao: 1 })).status,
	).toBe(400);
	checked(
		await gerente.put(`/api/contratos/${id}`, { dados, versao: 1 }),
		200,
		agreementWriteResponse,
	);
});

test("locação: dados inválidos respondem 400 com a mensagem por campo", async () => {
	const gerente = como("gerente");
	const { dados } = await locacao(gerente, "Inválida QA");
	for (const [mudanca, campo] of [
		[{ aluguel: "NaN" }, "aluguel"],
		[{ fim: "2026-01-01" }, "fim"],
		[{ garantia: "sem" }, "garantia"],
		[{ modalidade: "temporada" }, "modalidade"],
		[{ locatarios: dados.locadores }, "locatarios.0.nome"],
	] as const) {
		const resposta = await gerente.post("/api/contratos", { dados: { ...dados, ...mudanca } });
		expect(resposta.status, campo).toBe(400);
		expect(parsed(resposta, failureEnvelope).campos, campo).toHaveProperty([campo]);
	}
	expect((await gerente.post("/api/contratos", { dados: "texto" })).status).toBe(400);
});

test("contratos: perfis, acesso do corretor e contrato inexistente", async () => {
	const gerente = como("gerente"),
		corretor = como("corretor");
	const { dados } = await locacao(gerente, "Perfis QA");
	const contrato = checked(
		await gerente.post("/api/contratos", { dados }),
		201,
		agreementWriteResponse,
	).dados;
	const url = `/api/contratos/${contrato.id}`;
	expect((await stack.anonymous().get("/api/contratos")).status).toBe(401);
	for (const perfil of ["marketing", "financeiro"] as const satisfies readonly Perfil[]) {
		const sessao = como(perfil);
		for (const resposta of [
			await sessao.get("/api/contratos"),
			await sessao.get(url),
			await sessao.post("/api/contratos", { dados }),
			await sessao.get("/api/contratos/configuracao"),
			await sessao.get(`${url}/baixar/docx`),
		])
			expect(resposta.status, perfil).toBe(403);
	}
	// O corretor não vê contratos da gestão nem usa imóveis e contatos que não acessa.
	expect((await corretor.get(url)).status).toBe(404);
	expect(
		checked(
			await corretor.get("/api/contratos?modalidade=locacao"),
			200,
			agreementListResponse,
		).dados.some((item) => item.id === contrato.id),
	).toBe(false);
	expect(
		(await corretor.post("/api/contratos", { dados: { ...dados, titulo: "Outro" } })).status,
	).toBe(404);
	expect((await corretor.get(`${url}/baixar/docx`)).status).toBe(403);
	expect((await corretor.delete(`${url}?versao=1`)).status).toBe(403);
	// O corretor prepara contratos dos próprios imóveis e contatos, sem baixar.
	const proprio = await locacao(corretor, "Corretor QA");
	const meu = checked(
		await corretor.post("/api/contratos", { dados: proprio.dados }),
		201,
		agreementWriteResponse,
	).dados;
	expect(
		checked(await corretor.get(`/api/contratos/${meu.id}`), 200, agreementDetailResponse).dados
			.pode_baixar,
	).toBe(false);
	expect((await gerente.get(`/api/contratos/${meu.id}`)).status).toBe(200);
	for (const resposta of [
		await gerente.get(`/api/contratos/${inexistente}`),
		await gerente.put(`/api/contratos/${inexistente}`, { dados, versao: 1 }),
		await gerente.get(`/api/contratos/${inexistente}/baixar/docx`),
	])
		expect(resposta.status).toBe(404);
});

test("documentos: Word e PDF de cada versão, pendências e formato", async () => {
	const gerente = como("gerente");
	const { dados } = await locacao(gerente, "Documentos QA");
	const contrato = checked(
		await gerente.post("/api/contratos", { dados }),
		201,
		agreementWriteResponse,
	).dados;
	checked(
		await gerente.put(`/api/contratos/${contrato.id}`, {
			dados: { ...dados, aluguel: "1800.00" },
			versao: 1,
		}),
		200,
		agreementWriteResponse,
	);
	const word = await gerente.get(`/api/contratos/${contrato.id}/baixar/docx`);
	expect(word.status).toBe(200);
	expect(word.headers.get("content-type")).toBe(DOCX);
	expect(word.headers.get("content-disposition")).toContain(
		`attachment; filename*=UTF-8''${encodeURIComponent("Documentos QA contrato.docx")}`,
	);
	expect(word.headers.get("cache-control")).toBe("no-store");
	const texto = async (bytes: Uint8Array) =>
		(await (await JSZip.loadAsync(bytes)).file("word/document.xml")?.async("string")) ?? "";
	expect(await texto(word.bytes)).toContain("mil e oitocentos reais");
	const primeiraVersao = await gerente.get(`/api/contratos/${contrato.id}/baixar/docx?versao=1`);
	expect(await texto(primeiraVersao.bytes)).toContain("mil e quinhentos reais");
	expect((await gerente.get(`/api/contratos/${contrato.id}/baixar/docx?versao=9`)).status).toBe(
		404,
	);
	expect((await gerente.get(`/api/contratos/${contrato.id}/baixar/docx?versao=x`)).status).toBe(
		400,
	);

	const visualizar = await gerente.get(`/api/contratos/${contrato.id}/baixar/pdf?visualizar=1`);
	expect(visualizar.status).toBe(200);
	expect(visualizar.headers.get("content-type")).toBe("application/pdf");
	expect(visualizar.headers.get("content-disposition")).toMatch(/^inline/);
	expect(new TextDecoder().decode(visualizar.bytes.subarray(0, 5))).toBe("%PDF-");

	// Rascunho sem endereço nem inquilino: salva, mas não gera.
	const rascunho = await locacao(gerente, "Rascunho QA");
	const resposta = checked(
		await gerente.post("/api/contratos", {
			dados: { ...rascunho.dados, endereco_imovel: "", locatarios: [] },
		}),
		201,
		agreementWriteResponse,
	).dados;
	expect(resposta.pendencias).toEqual(["Informe o endereço do imóvel.", "Adicione inquilino."]);
	const bloqueado = await gerente.get(`/api/contratos/${resposta.id}/baixar/pdf`);
	expect(bloqueado.status).toBe(422);
	expect(parsed(bloqueado, failureEnvelope).mensagem).toContain("Adicione inquilino.");
});

test("contrato externo: anexos validados, visualização e histórico", async () => {
	const gerente = como("gerente");
	const imovel = await novoImovel(gerente);
	const [primeiro, segundo] = [
		await contato(gerente, "Externo QA A"),
		await contato(gerente, "Externo QA B"),
	];
	const dados = {
		externo: true,
		modalidade: "temporada",
		titulo: "Temporada externa QA",
		imovel_id: imovel.id,
		locadores: [{ contato_id: primeiro.id, nome: primeiro.nome, tipo_pessoa: "fisica" }],
		locatarios: [{ contato_id: segundo.id, nome: segundo.nome, tipo_pessoa: "fisica" }],
		aluguel: "900.00",
		inicio: "2026-12-20",
		fim: "2027-01-05",
	};
	expect(
		(await gerente.post("/api/contratos", { dados: { ...dados, fim: "2026-12-01" } })).status,
	).toBe(400);
	const contrato = checked(
		await gerente.post("/api/contratos", { dados }),
		201,
		agreementWriteResponse,
	).dados;
	expect((await gerente.get(`/api/contratos/${contrato.id}/baixar/pdf`)).status).toBe(422);
	expect((await anexar(gerente, contrato.id, new TextEncoder().encode("falso"))).status).toBe(400);
	expect((await anexar(gerente, contrato.id, pdf(), "text/html")).status).toBe(415);
	const arquivo = checked(
		await anexar(gerente, contrato.id, pdf()),
		201,
		agreementDocumentResponse,
	).dados;
	const lista = checked(
		await gerente.get("/api/contratos?modalidade=temporada"),
		200,
		agreementListResponse,
	).dados;
	expect(lista.find((item) => item.id === contrato.id)?.documento?.id).toBe(arquivo.id);

	const url = `/api/contratos/${contrato.id}/documentos/${arquivo.id}`;
	const ver = await gerente.get(`${url}?visualizar=1`);
	expect(ver.status).toBe(200);
	expect(ver.headers.get("content-disposition")).toMatch(/^inline/);
	expect(ver.headers.get("content-disposition")).toContain(
		encodeURIComponent("Temporada externa QA.pdf"),
	);
	expect(ver.bytes).toEqual(pdf());
	expect((await como("corretor").get(url)).status).toBe(403);
	expect(
		(await gerente.get(`/api/contratos/${contrato.id}/documentos/${inexistente}`)).status,
	).toBe(404);

	// Editar os metadados cria versão nova e mantém o arquivo atual até outro envio.
	checked(
		await gerente.put(`/api/contratos/${contrato.id}`, {
			dados: { ...dados, titulo: "Temporada revisada" },
			versao: 1,
		}),
		200,
		agreementWriteResponse,
	);
	const atual = checked(
		await gerente.get("/api/contratos?modalidade=temporada"),
		200,
		agreementListResponse,
	).dados;
	expect(atual.find((item) => item.id === contrato.id)?.documento?.id).toBe(arquivo.id);
	const detalhe = checked(
		await gerente.get(`/api/contratos/${contrato.id}`),
		200,
		agreementDetailResponse,
	).dados;
	expect([detalhe.versoes.length, detalhe.documentos.length]).toEqual([2, 1]);
	expect(detalhe.versoes.every((versao) => versao.externo)).toBe(true);
});

test("anexo Word é convertido em PDF para visualizar e o limite de arquivos é respeitado", async () => {
	const gerente = como("gerente");
	const { dados } = await locacao(gerente, "Anexo Word QA");
	const contrato = checked(
		await gerente.post("/api/contratos", { dados }),
		201,
		agreementWriteResponse,
	).dados;
	const word = (await gerente.get(`/api/contratos/${contrato.id}/baixar/docx`)).bytes;
	const arquivo = checked(
		await anexar(gerente, contrato.id, word, DOCX),
		201,
		agreementDocumentResponse,
	).dados;
	const original = await gerente.get(`/api/contratos/${contrato.id}/documentos/${arquivo.id}`);
	expect(original.headers.get("content-type")).toBe(DOCX);
	const convertido = await gerente.get(
		`/api/contratos/${contrato.id}/documentos/${arquivo.id}?formato=pdf`,
	);
	expect(convertido.headers.get("content-type")).toBe("application/pdf");
	for (let tentativa = 1; tentativa < 20; tentativa++)
		checked(await anexar(gerente, contrato.id, pdf()), 201, agreementDocumentResponse);
	expect((await anexar(gerente, contrato.id, pdf())).status).toBe(409);
});

test("um contrato ativo por imóvel, mesmo com gravações simultâneas; a exclusão libera o imóvel", async () => {
	const gerente = como("gerente");
	const { dados } = await locacao(gerente, "Único QA");
	const respostas = await Promise.all([
		gerente.post("/api/contratos", { dados }),
		gerente.post("/api/contratos", { dados: { ...dados, titulo: "Duplicado" } }),
	]);
	expect(respostas.map((resposta) => resposta.status).sort()).toEqual([201, 409]);
	const conflito = respostas.find((resposta) => resposta.status === 409);
	if (conflito) expect(parsed(conflito, failureEnvelope).campos).toHaveProperty("imovel_id");
	const criado = respostas.find((resposta) => resposta.status === 201);
	if (!criado) throw new Error("Nenhum contrato criado.");
	const contrato = parsed(criado, agreementWriteResponse).dados;
	expect((await gerente.delete(`/api/contratos/${contrato.id}`)).status).toBe(400);
	expect((await gerente.delete(`/api/contratos/${contrato.id}?versao=2`)).status).toBe(409);
	expect((await gerente.delete(`/api/contratos/${contrato.id}?versao=1`)).status).toBe(204);
	expect((await gerente.get(`/api/contratos/${contrato.id}`)).status).toBe(404);
	expect((await gerente.delete(`/api/contratos/${contrato.id}?versao=1`)).status).toBe(404);
	checked(await gerente.post("/api/contratos", { dados }), 201, agreementWriteResponse);
});

test("cônjuge informado no contrato vira vínculo; outro cônjuge para a mesma pessoa é recusado", async () => {
	const gerente = como("gerente");
	const { dados, contatos } = await locacao(gerente, "Cônjuge contrato QA");
	const conjuge = await contato(gerente, "Cônjuge contrato QA esposo");
	const locadora = parte(contatos[0], {
		conjuge: {
			...parte(conjuge, { tratamento: "masculino", estado_civil: "casado" }),
			conjuge: undefined,
		},
	});
	checked(
		await gerente.post("/api/contratos", { dados: { ...dados, locadores: [locadora] } }),
		201,
		agreementWriteResponse,
	);
	expect(
		checked(
			await gerente.get(`/api/contatos/${contatos[0].id}/conjuges`),
			200,
			contactSpouseResponse,
		).dados.conjuge_id,
	).toBe(conjuge.id);
	const outro = await locacao(gerente, "Cônjuge contrato QA 2");
	const resposta = await gerente.post("/api/contratos", {
		dados: {
			...outro.dados,
			locadores: [{ ...parte(outro.contatos[0]), conjuge: locadora.conjuge }],
		},
	});
	expect(resposta.status).toBe(409);
	expect(parsed(resposta, failureEnvelope).mensagem).toMatch(/cônjuge/);
});

test("venda de herdeiros gerada: qualificação completa, soma das parcelas e Word", async () => {
	const gerente = como("gerente");
	const imovel = await novoImovel(gerente);
	const [primeiro, segundo] = [
		await contato(gerente, "Venda QA vendedora"),
		await contato(gerente, "Venda QA compradora"),
	];
	const dados = {
		modalidade: "venda",
		titulo: "Venda QA",
		imovel_id: imovel.id,
		locadores: [parte(primeiro)],
		locatarios: [parte(segundo)],
		aluguel: "200000.00",
		inicio: "2026-10-11",
		venda: {
			falecidos: "Pessoa falecida, CPF 123.456.789-01",
			descricao_imovel: "Rua Exemplo, 20, matrícula 1234",
			sinal: "50000.00",
			comissao: "10000.00",
			comissao_vendedores: "10000.00",
			distribuicao_sinal: "Vendedora — 100% — R$ 40.000,00",
			contas: "Vendedora — Banco 001, agência 1234, conta 5678-9",
			saldo: "150000.00",
			distribuicao_saldo: "Vendedora — 100% — R$ 150.000,00",
			prazo_posse: "30",
		},
	};
	const ruim = await gerente.post("/api/contratos", {
		dados: { ...dados, venda: { ...dados.venda, saldo: "1.00" } },
	});
	expect(parsed(ruim, failureEnvelope).campos).toHaveProperty("saldo");
	const contrato = checked(
		await gerente.post("/api/contratos", { dados }),
		201,
		agreementWriteResponse,
	).dados;
	expect(contrato.pendencias).toEqual([]);
	const lista = checked(
		await gerente.get("/api/contratos?modalidade=venda"),
		200,
		agreementListResponse,
	).dados;
	expect(lista.find((item) => item.id === contrato.id)).toMatchObject({
		valor: "200000.00",
		fim: "",
	});
	const word = await gerente.get(`/api/contratos/${contrato.id}/baixar/docx`);
	expect(word.status).toBe(200);
	const xml =
		(await (await JSZip.loadAsync(word.bytes)).file("word/document.xml")?.async("string")) ?? "";
	expect(xml).toContain("duzentos mil reais");
});

test("configuração padrão: perfis, validação e alteração concorrente", async () => {
	const gerente = como("gerente");
	const atual = await configuracao();
	expect(atual.dados.clausula_seguro).toContain("LOFT");
	expect(atual.dados.indice_reajuste).toBe("Todos");
	expect(
		checked(
			await como("corretor").get("/api/contratos/configuracao"),
			200,
			agreementSettingsResponse,
		).dados.versao,
	).toBe(atual.versao);
	expect(
		(
			await como("corretor").put("/api/contratos/configuracao", {
				dados: atual.dados,
				versao: atual.versao,
			})
		).status,
	).toBe(403);
	const invalida = await gerente.put("/api/contratos/configuracao", {
		dados: { ...atual.dados, prazo_meses: 0 },
		versao: atual.versao,
	});
	expect(invalida.status).toBe(400);
	const semReajuste = await gerente.put("/api/contratos/configuracao", {
		dados: { ...atual.dados, indice_reajuste: "Sem reajuste" },
		versao: atual.versao,
	});
	expect(semReajuste.status).toBe(400);
	const nova = { ...atual.dados, multa_atraso: "2", prazo_meses: 30 };
	const salvas = await Promise.all([
		gerente.put("/api/contratos/configuracao", { dados: nova, versao: atual.versao }),
		gerente.put("/api/contratos/configuracao", { dados: nova, versao: atual.versao }),
	]);
	expect(salvas.map((resposta) => resposta.status).sort()).toEqual([200, 409]);
	const depois = await configuracao();
	expect(depois).toMatchObject({ versao: atual.versao + 1, dados: { prazo_meses: 30 } });
	// Devolve o padrão para os outros testes.
	checked(
		await gerente.put("/api/contratos/configuracao", { dados: atual.dados, versao: depois.versao }),
		200,
		agreementSettingsResponse,
	);
});

test("modelo base para download: gestão escolhe modalidade e garantia", async () => {
	const gerente = como("gerente");
	const resposta = await gerente.get(
		"/api/contratos/modelo-base?modalidade=locacao&garantia=seguro",
	);
	expect(resposta.status).toBe(200);
	expect(resposta.headers.get("content-type")).toBe(DOCX);
	expect(resposta.headers.get("content-disposition")).toContain(
		encodeURIComponent("Contrato base - Locação seguro-fiança.docx"),
	);
	const xml =
		(await (await JSZip.loadAsync(resposta.bytes)).file("word/document.xml")?.async("string")) ??
		"";
	// O campo é dividido em trechos pela formatação; o texto corrido o traz inteiro.
	expect(xml.replaceAll(/<[^>]+>/g, "")).toContain("[NOME COMPLETO DO LOCADOR]");
	expect((await gerente.get("/api/contratos/modelo-base?modalidade=temporada")).status).toBe(400);
	expect((await como("corretor").get("/api/contratos/modelo-base?modalidade=venda")).status).toBe(
		403,
	);
});

test("documentos base de cadastro: Word e PDF, modalidade, formato e perfis", async () => {
	const casos = [
		["venda", "autorizacao_venda", "AUTORIZAÇÃO DE VENDA", "Autorização de venda"],
		["locacao", "ficha_locacao", "(  ) FIADOR(A)", "Ficha de cadastro de locação"],
	] as const;
	for (const perfil of PERFIS) {
		const resposta = await como(perfil).get(
			"/api/contratos/modelo-base?modalidade=venda&tipo=autorizacao_venda&formato=docx",
		);
		expect(resposta.status).toBe(perfil === "administrador" || perfil === "gerente" ? 200 : 403);
	}
	const gerente = como("gerente");
	for (const [modalidade, tipo, trecho, nome] of casos) {
		const word = await gerente.get(
			`/api/contratos/modelo-base?modalidade=${modalidade}&tipo=${tipo}&formato=docx`,
		);
		expect(word.status).toBe(200);
		expect(word.headers.get("content-type")).toBe(DOCX);
		expect(word.headers.get("content-disposition")).toContain(encodeURIComponent(`${nome}.docx`));
		const xml = await lerParte(await JSZip.loadAsync(word.bytes), "word/document.xml");
		expect(xml.replaceAll(/<[^>]+>/g, "")).toContain(trecho);
		const semFormato = await gerente.get(
			`/api/contratos/modelo-base?modalidade=${modalidade}&tipo=${tipo}`,
		);
		expect(semFormato.status).toBe(200);
		expect(semFormato.headers.get("content-type")).toBe(DOCX);
		const pdf = await gerente.get(
			`/api/contratos/modelo-base?modalidade=${modalidade}&tipo=${tipo}&formato=pdf`,
		);
		expect(pdf.status).toBe(200);
		expect(pdf.headers.get("content-type")).toBe("application/pdf");
		expect(pdf.headers.get("content-disposition")).toContain(encodeURIComponent(`${nome}.pdf`));
		expect(Buffer.from(pdf.bytes).subarray(0, 5).toString()).toBe("%PDF-");
	}
	for (const consulta of [
		"modalidade=venda&tipo=ficha_locacao",
		"modalidade=locacao&tipo=autorizacao_venda",
		"modalidade=locacao&tipo=autorizacao_locacao",
		"modalidade=temporada&tipo=ficha_locacao",
		"modalidade=locacao&tipo=ficha_locacao&formato=exe",
		"modalidade=locacao&tipo=ficha_locacao&formato=",
		"modalidade=locacao&tipo=inexistente",
	]) {
		checked(await gerente.get(`/api/contratos/modelo-base?${consulta}`), 400, failureEnvelope);
	}
	const respostas = await Promise.all(
		Array.from({ length: 3 }, () =>
			gerente.get("/api/contratos/modelo-base?modalidade=locacao&tipo=ficha_locacao&formato=pdf"),
		),
	);
	for (const resposta of respostas) {
		expect(resposta.status).toBe(200);
		expect(Buffer.from(resposta.bytes).subarray(0, 5).toString()).toBe("%PDF-");
	}
});

test("administração: snapshot, download, validação e concorrência", async () => {
	const gerente = como("gerente");
	const { dados, contatos } = await locacao(gerente, "Administração QA");
	checked(
		await gerente.put(`/api/contatos/${contatos[0].id}`, {
			nome: contatos[0].nome,
			dados_bancarios: {
				banco: "Banco QA",
				agencia: "0001",
				conta: "123-4",
				tipo: "corrente",
				titular: contatos[0].nome,
				documento: presente(dados.locadores[0], "locadora").cpf,
				repasse_metodo: "pix",
				pix: "repasse@example.com",
			},
		}),
		200,
		contactWriteResponse,
	);
	await db.query(
		"INSERT INTO imovel_proprietarios (imovel_id, contato_id, percentual) VALUES ($1, $2, 60) ON CONFLICT (imovel_id, contato_id) DO UPDATE SET percentual = 60",
		[dados.imovel_id, contatos[0].id],
	);
	const payload = { ...dados, com_administracao: true, repasse_metodo: "pix" };
	const contrato = checked(
		await gerente.post("/api/contratos", { dados: payload }),
		201,
		agreementWriteResponse,
	).dados;
	expect(contrato.dados.administracao?.locadores[0]?.banco.banco).toBe("Banco QA");
	expect(contrato.dados.administracao?.locadores[0]?.banco.repasse_metodo).toBe("pix");
	expect(contrato.dados.administracao?.locadores[0]?.percentual).toBe("60.00");
	checked(
		await gerente.put(`/api/contatos/${contatos[0].id}`, {
			nome: contatos[0].nome,
			dados_bancarios: { repasse_metodo: "invalido" },
		}),
		400,
		failureEnvelope,
	);
	expect(
		(await gerente.get(`/api/contratos/${contrato.id}/baixar/docx?tipo=administracao`)).status,
	).toBe(200);
	checked(
		await gerente.post("/api/contratos", { dados: { ...payload, com_administracao: "sim" } }),
		400,
		failureEnvelope,
	);
	checked(
		await gerente.get(`/api/contratos/${inexistente}/baixar/docx?tipo=administracao`),
		404,
		failureEnvelope,
	);
	const results = await Promise.all(
		["1600.00", "1700.00"].map((aluguel) =>
			gerente.put(`/api/contratos/${contrato.id}`, {
				dados: { ...payload, aluguel },
				versao: contrato.versao,
			}),
		),
	);
	expect(results.map((resposta) => resposta.status).sort()).toEqual([200, 409]);
	for (const perfil of ["administrador", "gerente", "corretor"] as const) {
		expect(
			(await como(perfil).get(`/api/contratos/${contrato.id}/baixar/docx?tipo=administracao`))
				.status,
		).toBe(perfil === "corretor" ? 403 : 200);
	}
});

test("administração de locação externa mantém dados históricos de repasse", async () => {
	const gerente = como("gerente");
	const { dados, contatos } = await locacao(gerente, "ADM externa QA");
	const locadora = contatos[0],
		banco = {
			banco: "Banco original QA",
			agencia: "001",
			conta: "111-2",
			tipo: "corrente",
			titular: locadora.nome,
			documento: presente(dados.locadores[0], "locadora").cpf,
		};
	checked(
		await gerente.put(`/api/contatos/${locadora.id}`, {
			nome: locadora.nome,
			sexo: "feminino",
			cpf: presente(dados.locadores[0], "locadora").cpf,
			nacionalidade: "Brasileira",
			dados_bancarios: banco,
		}),
		200,
		contactWriteResponse,
	);
	const payload = { ...dados, externo: true, com_administracao: true };
	const contrato = checked(
		await gerente.post("/api/contratos", { dados: payload }),
		201,
		agreementWriteResponse,
	).dados;
	expect(contrato.dados.administracao?.locadores[0]?.banco.banco).toBe("Banco original QA");
	checked(
		await gerente.put(`/api/contatos/${locadora.id}`, {
			nome: locadora.nome,
			dados_bancarios: { ...banco, banco: "Banco novo QA" },
		}),
		200,
		contactWriteResponse,
	);
	const antigo = checked(
		await gerente.get(`/api/contratos/${contrato.id}`),
		200,
		agreementDetailResponse,
	).dados;
	expect(antigo.dados.administracao?.locadores[0]?.banco.banco).toBe("Banco original QA");
	expect(
		(await gerente.get(`/api/contratos/${contrato.id}/baixar/docx?tipo=administracao&versao=1`))
			.status,
	).toBe(200);
	const novo = checked(
		await gerente.put(`/api/contratos/${contrato.id}`, { dados: payload, versao: contrato.versao }),
		200,
		agreementWriteResponse,
	).dados;
	expect(novo.dados.administracao?.locadores[0]?.banco.banco).toBe("Banco novo QA");
	checked(
		await gerente.get(`/api/contratos/${contrato.id}/baixar/docx?tipo=invalido`),
		400,
		failureEnvelope,
	);
	checked(
		await gerente.put(`/api/contratos/${contrato.id}`, {
			dados: { ...payload, com_administracao: false },
			versao: novo.versao,
		}),
		200,
		agreementWriteResponse,
	);
	checked(
		await gerente.get(`/api/contratos/${contrato.id}/baixar/docx?tipo=administracao`),
		404,
		failureEnvelope,
	);
	expect(
		(await gerente.get(`/api/contratos/${contrato.id}/baixar/docx?tipo=administracao&versao=1`))
			.status,
	).toBe(200);
});

test("corretor salva locação com administração sem receber os dados bancários do repasse", async () => {
	const corretor = como("corretor"),
		gerente = como("gerente");
	const { dados, contatos } = await locacao(corretor, "ADM corretor QA");
	checked(
		await gerente.put(`/api/contatos/${contatos[0].id}`, {
			nome: contatos[0].nome,
			dados_bancarios: {
				banco: "Banco sigiloso QA",
				agencia: "0002",
				conta: "987-6",
				tipo: "corrente",
				titular: contatos[0].nome,
				documento: presente(dados.locadores[0], "locadora").cpf,
			},
		}),
		200,
		contactWriteResponse,
	);
	const salvo = await corretor.post("/api/contratos", {
		dados: { ...dados, com_administracao: true },
	});
	const { id } = checked(salvo, 201, agreementWriteResponse).dados;
	const lido = await corretor.get(`/api/contratos/${id}`);
	checked(lido, 200, agreementDetailResponse);
	for (const resposta of [salvo, lido]) {
		const contrato = rawData(resposta).dados;
		expect(contrato).toMatchObject({ com_administracao: true, administracao: null });
		expect(resposta.text).not.toContain("Banco sigiloso QA");
	}
	// A gestão recebe o mesmo contrato com o repasse capturado.
	expect(
		checked(await gerente.get(`/api/contratos/${id}`), 200, agreementDetailResponse).dados.dados
			.administracao?.locadores[0]?.banco.banco,
	).toBe("Banco sigiloso QA");
});

test("contrato completa o telefone vazio do contato e preserva o que já existe", async () => {
	const gerente = como("gerente");
	const { dados, contatos } = await locacao(gerente, "Telefone QA");
	const [locadora, locataria] = contatos;
	const telefone = `+55839${String(faker.number.int({ min: 10000000, max: 99999999 }))}`;
	checked(
		await gerente.put(`/api/contatos/${locataria.id}`, {
			nome: locataria.nome,
			telefones: [{ numero: "+5583988887777" }],
		}),
		200,
		contactWriteResponse,
	);
	checked(
		await gerente.post("/api/contratos", {
			dados: {
				...dados,
				locadores: [parte(locadora, { telefone })],
				locatarios: [parte(locataria, { telefone })],
			},
		}),
		201,
		agreementWriteResponse,
	);
	const ficha = async (id: string) =>
		checked(await gerente.get(`/api/contatos/${id}`), 200, contactDetailResponse).dados;
	const completada = await ficha(locadora.id);
	expect(completada.telefone).toBe(telefone);
	expect(completada.telefones).toEqual([expect.objectContaining({ numero: telefone })]);
	const preservada = await ficha(locataria.id);
	expect(preservada.telefone).toBe("+5583988887777");
	expect(preservada.telefones).toEqual([expect.objectContaining({ numero: "+5583988887777" })]);
});

test("painel de contratos inclui imóvel e vencimento, sem dados bancários", async () => {
	const gerente = como("gerente");
	const { dados, imovel } = await locacao(gerente, "Painel QA");
	const salvo = checked(
		await gerente.post("/api/contratos", { dados }),
		201,
		agreementWriteResponse,
	).dados;
	const resposta = await gerente.get("/api/contratos?modalidade=locacao");
	expect(resposta.status).toBe(200);
	const body = JSON.parse(resposta.text) as {
		dados: { id: string; imovel: { id: string }; gestao: { vencimento: string } }[];
	};
	const linha = body.dados.find((item) => item.id === salvo.id);
	expect(linha?.imovel?.id).toBe(imovel.id);
	expect(linha?.gestao?.vencimento).toBe(dados.vencimento);
	expect(resposta.text).not.toContain("dados_bancarios");
});

test("modelo base ADM: gestão baixa sem dados e corretor não acessa", async () => {
	for (const perfil of ["administrador", "gerente"] as const) {
		const resposta = await como(perfil).get(
			"/api/contratos/modelo-base?modalidade=locacao&tipo=administracao",
		);
		expect(resposta.status).toBe(200);
		const xml = await lerParte(await JSZip.loadAsync(resposta.bytes), "word/document.xml");
		expect(xml).toContain("[BANCO]");
	}
	expect(
		(await como("corretor").get("/api/contratos/modelo-base?modalidade=locacao&tipo=administracao"))
			.status,
	).toBe(403);
	expect(
		(await como("gerente").get("/api/contratos/modelo-base?modalidade=venda&tipo=administracao"))
			.status,
	).toBe(400);
});

test("dia de pagamento persiste de 1 a 31 e recusa valores inválidos", async () => {
	const sessao = como("gerente");
	const { dados } = await locacao(sessao, "Dia mensal QA");
	for (const dia of [0, 32, 1.5, "31"]) {
		checked(
			await sessao.post("/api/contratos", { dados: { ...dados, dia_pagamento: dia } }),
			400,
			failureEnvelope,
		);
	}
	const criado = checked(
		await sessao.post("/api/contratos", { dados: { ...dados, dia_pagamento: 31 } }),
		201,
		agreementWriteResponse,
	).dados;
	const detalhe = checked(
		await sessao.get(`/api/contratos/${criado.id}`),
		200,
		agreementDetailResponse,
	).dados;
	expect(detalhe.dados).toMatchObject({ dia_pagamento: 31 });
});

test("imóveis próprios: configuração, permissões, validação e concorrência", async () => {
	const gerente = como("gerente"),
		url = "/api/contratos/proprios";
	for (const perfil of PERFIS) {
		const resposta = await como(perfil).get(url);
		if (perfil === "administrador" || perfil === "gerente")
			checked(resposta, 200, ownedPropertyResponse);
		else {
			checked(resposta, 403, failureEnvelope);
			expect(resposta.text).not.toContain("proprietarios");
			checked(await como(perfil).put(url, { versao: 1, regras: [] }), 403, failureEnvelope);
		}
	}
	const dono = await contato(gerente, "Nivaldo Garcia Neto");
	const imovel = await novoImovel(gerente, { proprietarios: [{ id: dono.id, percentual: 100 }] });
	const outro = await novoImovel(gerente);
	const comprador = await contato(gerente, "Locatário imóvel próprio QA");
	const contrato = checked(
		await gerente.post("/api/contratos", {
			dados: {
				externo: true,
				modalidade: "locacao",
				titulo: "Próprio QA",
				imovel_id: imovel.id,
				locadores: [{ contato_id: dono.id, nome: dono.nome, tipo_pessoa: "fisica" }],
				locatarios: [{ contato_id: comprador.id, nome: comprador.nome, tipo_pessoa: "fisica" }],
				aluguel: "1800.00",
				inicio: "2026-01-01",
				fim: "2027-01-01",
				dia_pagamento: 31,
			},
		}),
		201,
		agreementWriteResponse,
	).dados;
	expect(
		checked(
			await gerente.get("/api/contratos?modalidade=locacao"),
			200,
			agreementListResponse,
		).dados.find((linha) => linha.id === contrato.id),
	).toMatchObject({ proprio: true, gestao: { dia_pagamento: 31 } });
	const configuracaoProprios = checked(await gerente.get(url), 200, ownedPropertyResponse).dados;
	expect(
		configuracaoProprios.proprietarios.find((proprietario) => proprietario.id === dono.id),
	).toMatchObject({
		padrao: true,
		imoveis: [{ id: imovel.id, foto: null, inquilinos: [comprador.nome] }],
	});
	checked(
		await gerente.put(url, {
			versao: configuracaoProprios.versao,
			regras: [{ contato_id: inexistente, todos: true, imoveis: [] }],
		}),
		404,
		failureEnvelope,
	);
	checked(
		await gerente.put(url, {
			versao: configuracaoProprios.versao,
			regras: [{ contato_id: dono.id, todos: false, imoveis: [outro.id] }],
		}),
		400,
		failureEnvelope,
	);
	checked(
		await gerente.put(url, {
			versao: configuracaoProprios.versao,
			regras: [{ contato_id: dono.id, todos: "sim", imoveis: [] }],
		}),
		400,
		failureEnvelope,
	);
	checked(
		await gerente.put(url, {
			versao: configuracaoProprios.versao,
			regras: [{ contato_id: dono.id, adicionado: false, todos: true, imoveis: [] }],
		}),
		400,
		failureEnvelope,
	);
	const regra = { contato_id: dono.id, todos: false, imoveis: [imovel.id] };
	const respostas = await Promise.all([
		gerente.put(url, { versao: configuracaoProprios.versao, regras: [regra] }),
		como("administrador").put(url, { versao: configuracaoProprios.versao, regras: [regra] }),
	]);
	expect(respostas.map((resposta) => resposta.status).sort()).toEqual([200, 409]);
	for (const resposta of respostas)
		if (resposta.status === 200) checked(resposta, 200, ownedPropertyResponse);
		else checked(resposta, 409, failureEnvelope);
	const novo = checked(await gerente.get(url), 200, ownedPropertyResponse).dados;
	expect(novo.regras).toEqual([regra]);
	// Explicit empty selection disables the default rather than re-enabling it.
	checked(
		await gerente.put(url, {
			versao: novo.versao,
			regras: [{ ...regra, adicionado: false, imoveis: [] }],
		}),
		200,
		ownedPropertyResponse,
	);
	expect(checked(await gerente.get(url), 200, ownedPropertyResponse).dados.regras).toEqual([
		{ ...regra, adicionado: false, imoveis: [] },
	]);
	checked(await gerente.get(`/api/contatos/${dono.id}`), 200, contactDetailResponse);
	expect(
		checked(
			await gerente.get("/api/contratos?modalidade=locacao"),
			200,
			agreementListResponse,
		).dados.find((linha) => linha.id === contrato.id)?.proprio,
	).toBe(false);
});

test("venda externa: comissão, datas, cônjuges e versões preservadas", async () => {
	const gerente = como("gerente");
	const contatoVendedor = await contato(gerente, "Vendedor casado QA"),
		contatoConjuge = await contato(gerente, "Cônjuge vendedor QA"),
		comprador = await contato(gerente, "Comprador QA");
	expect(
		(
			await gerente.post(`/api/contatos/${contatoVendedor.id}/relacoes`, {
				tipo: "conjuge",
				contato_id: contatoConjuge.id,
			})
		).status,
	).toBe(200);
	const imovel = await novoImovel(gerente);
	const parte = (contato: { id: string; nome: string }) => ({
		contato_id: contato.id,
		nome: contato.nome,
		tipo_pessoa: "fisica",
	});
	const dados = {
		externo: true,
		modalidade: "venda",
		titulo: "Venda operacional QA",
		imovel_id: imovel.id,
		aluguel: "200000.00",
		inicio: "2026-10-17",
		fim: "",
		locadores: [parte(contatoVendedor)],
		locatarios: [parte(comprador)],
	};
	checked(
		await gerente.post("/api/contratos", {
			dados: { ...dados, locadores: [parte(contatoVendedor), parte(contatoConjuge)] },
		}),
		400,
		failureEnvelope,
	);
	const criado = checked(
		await gerente.post("/api/contratos", { dados }),
		201,
		agreementWriteResponse,
	).dados;
	expect(criado.dados).toHaveProperty("financeiro.comissao_valor", "10000.00");
	const financeiro = {
		comissao_percentual: "6",
		comissao_valor: "12000.00",
		pagamento: "2026-11-17",
		finalizacao: "2026-12-17",
	};
	checked(
		await gerente.put(`/api/contratos/${criado.id}`, {
			versao: 1,
			dados: { ...dados, financeiro: { ...financeiro, finalizacao: "2020-01-01" } },
		}),
		400,
		failureEnvelope,
	);
	const atualizado = checked(
		await gerente.put(`/api/contratos/${criado.id}`, {
			versao: 1,
			dados: { ...dados, financeiro },
		}),
		200,
		agreementWriteResponse,
	).dados;
	expect(atualizado.dados).toHaveProperty("financeiro", financeiro);
	const lista = checked(
		await gerente.get("/api/contratos?modalidade=venda"),
		200,
		agreementListResponse,
	).dados;
	expect(lista.find((linha) => linha.id === criado.id)?.fim).toBe("2026-12-17");
	const antiga = (
		await db.query("SELECT dados FROM contrato_versoes WHERE contrato_id=$1 AND versao=1", [
			criado.id,
		])
	).rows[0];
	expect(antiga.dados.financeiro.comissao_valor).toBe("10000.00");
});

test("minuta ADM sem banco baixa Word e PDF válidos, inclusive na visualização", async () => {
	const gerente = como("gerente");
	const { dados } = await locacao(gerente, "ADM minuta campos pendentes QA");
	const contrato = checked(
		await gerente.post("/api/contratos", { dados: { ...dados, com_administracao: true } }),
		201,
		agreementWriteResponse,
	).dados;
	const word = await gerente.get(`/api/contratos/${contrato.id}/baixar/docx?tipo=administracao`);
	expect(word.status).toBe(200);
	const zip = await JSZip.loadAsync(word.bytes);
	expect(await lerParte(zip, "word/document.xml")).toContain("[AGÊNCIA]");
	for (const visualizar of ["", "&visualizar=1"]) {
		const pdf = await gerente.get(
			`/api/contratos/${contrato.id}/baixar/pdf?tipo=administracao${visualizar}`,
		);
		expect(pdf.status).toBe(200);
		expect(Buffer.from(pdf.bytes).subarray(0, 5).toString()).toBe("%PDF-");
	}
});

test("ADM captura percentuais do imóvel e preferências individuais de quatro proprietários", async () => {
	const gerente = como("gerente");
	const { dados, contatos } = await locacao(gerente, "Quatro proprietários QA");
	const owners = [contatos[0]];
	for (const numero of [2, 3, 4])
		owners.push(await contato(gerente, `Proprietário repasse QA ${String(numero)}`));
	for (const [posicao, contatoDono] of owners.entries())
		checked(
			await gerente.put(`/api/contatos/${contatoDono.id}`, {
				nome: contatoDono.nome,
				dados_bancarios: {
					repasse_metodo: posicao === 0 ? "pix" : "dinheiro",
					pix: posicao === 0 ? "dono@example.com" : "",
				},
			}),
			200,
			contactWriteResponse,
		);
	await gerente.put(`/api/imoveis/${dados.imovel_id}`, {
		proprietarios: owners.map((dono) => ({ id: dono.id, percentual: 25 })),
	});
	const contrato = checked(
		await gerente.post("/api/contratos", {
			dados: {
				...dados,
				externo: true,
				com_administracao: true,
				repasse_metodo: "transferencia",
				locadores: owners.map((dono) => ({
					contato_id: dono.id,
					nome: dono.nome,
					tipo_pessoa: "fisica",
				})),
			},
		}),
		201,
		agreementWriteResponse,
	).dados;
	expect(contrato.dados.administracao?.locadores.map((locador) => locador.percentual)).toEqual([
		"25.00",
		"25.00",
		"25.00",
		"25.00",
	]);
	expect(
		contrato.dados.administracao?.locadores.map((locador) => locador.banco.repasse_metodo),
	).toEqual(["pix", "dinheiro", "dinheiro", "dinheiro"]);
	expect(contrato.dados.administracao?.repasse_metodo).toBeUndefined();
});

test("vistoria: downloads concorrentes, validação, ausência e perfis", async () => {
	const sessaoGerente = como("gerente"),
		{ dados } = await locacao(sessaoGerente, "Vistoria QA");
	const contrato = checked(
		await sessaoGerente.post("/api/contratos", { dados }),
		201,
		agreementWriteResponse,
	).dados;
	const url = `/api/contratos/${contrato.id}/vistoria/xlsx`;
	const preview = await sessaoGerente.get(
		`/api/contratos/${contrato.id}/vistoria/pdf?visualizar=1`,
	);
	expect(preview.status).toBe(200);
	expect(preview.headers.get("content-type")).toBe("application/pdf");
	expect(preview.headers.get("content-disposition")).toMatch(/^inline/);
	expect(new TextDecoder().decode(preview.bytes.subarray(0, 5))).toBe("%PDF-");

	for (const perfil of PERFIS) {
		const resposta = await como(perfil).get(url);
		if (["administrador", "gerente"].includes(perfil)) {
			expect(resposta.status).toBe(200);
			expect(resposta.headers.get("content-type")).toContain("spreadsheetml.sheet");
			const z = await JSZip.loadAsync(resposta.bytes);
			expect(z.file("xl/workbook.xml")).not.toBeNull();
		} else checked(resposta, 403, failureEnvelope);
	}
	checked(
		await sessaoGerente.get(`/api/contratos/${contrato.id}/vistoria/txt`),
		400,
		failureEnvelope,
	);
	checked(
		await sessaoGerente.get(`/api/contratos/${inexistente}/vistoria/xlsx`),
		404,
		failureEnvelope,
	);
	const respostas = await Promise.all([sessaoGerente.get(url), sessaoGerente.get(url)]);
	expect(respostas.map((resposta) => resposta.status)).toEqual([200, 200]);
	for (const tipo of ["Flat", "Kitnet"]) {
		await db.query("UPDATE imoveis SET tipo_imovel=$1 WHERE id=$2", [tipo, dados.imovel_id]);
		const arquivo = await sessaoGerente.get(url);
		expect(arquivo.status).toBe(200);
		const zip = await JSZip.loadAsync(arquivo.bytes);
		expect(await lerParte(zip, "xl/worksheets/sheet1.xml")).toContain(`Vistoria (${tipo}`);
		const pdf = await sessaoGerente.get(`/api/contratos/${contrato.id}/vistoria/pdf?visualizar=1`);
		expect(pdf.status).toBe(200);
		expect(pdf.headers.get("content-type")).toBe("application/pdf");
	}
}, 120_000);

test("documentos por categoria preservam histórico e isolam contrato, ADM e vistorias", async () => {
	const sessaoGerente = como("gerente");
	const { dados } = await locacao(sessaoGerente, "Categorias QA");
	const contratoCriado = checked(
		await sessaoGerente.post("/api/contratos", { dados }),
		201,
		agreementWriteResponse,
	).dados;
	const upload = (sessao: Session, id: string, categoria: string) =>
		sessao.request("POST", `/api/contratos/${id}/documentos?categoria=${categoria}`, {
			body: pdf(),
			contentType: "application/pdf",
			headers: { "X-File-Name": "Documento.pdf" },
		});
	expect((await upload(sessaoGerente, contratoCriado.id, "invalido")).status).toBe(400);
	expect((await upload(sessaoGerente, inexistente, "contrato")).status).toBe(404);
	for (const perfil of PERFIS) {
		const resposta = await upload(como(perfil), contratoCriado.id, "vistoria_entrada");
		expect(resposta.status).toBe(
			["administrador", "gerente"].includes(perfil) ? 201
			: perfil === "corretor" ? 404
			: 403,
		);
	}
	const resultados = await Promise.all([
		upload(sessaoGerente, contratoCriado.id, "administracao"),
		upload(sessaoGerente, contratoCriado.id, "vistoria_saida"),
		upload(sessaoGerente, contratoCriado.id, "contrato"),
		upload(sessaoGerente, contratoCriado.id, "contrato"),
	]);
	resultados.forEach((resposta) => checked(resposta, 201, agreementDocumentResponse));
	const detalhe = checked(
		await sessaoGerente.get(`/api/contratos/${contratoCriado.id}`),
		200,
		agreementDetailResponse,
	).dados;
	expect(detalhe.documentos.filter((anexo) => anexo.categoria === "contrato")).toHaveLength(2);
	expect(detalhe.documentos.some((anexo) => anexo.categoria === "administracao")).toBe(true);
	expect(detalhe.documentos.some((anexo) => anexo.categoria === "vistoria_saida")).toBe(true);
	const lista = checked(
		await sessaoGerente.get("/api/contratos?modalidade=locacao"),
		200,
		agreementListResponse,
	).dados;
	expect(lista.find((anexo) => anexo.id === contratoCriado.id)?.documento?.categoria).toBe(
		"contrato",
	);
	for (const anexo of detalhe.documentos)
		expect(
			(await sessaoGerente.get(`/api/contratos/${contratoCriado.id}/documentos/${anexo.id}`))
				.status,
		).toBe(200);
});

test("locação externa preserva condições, fiadores e gestão após editar", async () => {
	const sessaoGerente = como("gerente");
	const { dados } = await locacao(sessaoGerente, "Externo completo QA");
	const contrato = checked(
		await sessaoGerente.post("/api/contratos", { dados: { ...dados, externo: true } }),
		201,
		agreementWriteResponse,
	).dados;
	expect("garantia" in contrato.dados && contrato.dados.garantia).toBe("caucao");
	expect("pagamento" in contrato.dados && contrato.dados.pagamento).toBe("pix");
	const editado = checked(
		await sessaoGerente.put(`/api/contratos/${contrato.id}`, {
			versao: contrato.versao,
			dados: { ...contrato.dados, condominio: "350.00", dia_pagamento: 15 },
		}),
		200,
		agreementWriteResponse,
	).dados;
	expect("condominio" in editado.dados && editado.dados.condominio).toBe("350.00");
	expect(
		(
			await sessaoGerente.put(`/api/contratos/${contrato.id}`, {
				versao: editado.versao,
				dados: { ...editado.dados, dia_pagamento: 32 },
			})
		).status,
	).toBe(400);
	expect(
		(
			await sessaoGerente.put(`/api/contratos/${contrato.id}`, {
				versao: contrato.versao,
				dados: contrato.dados,
			})
		).status,
	).toBe(409);
});

test("locação externa com garantia cadastra a pessoa digitada como contato privado", async () => {
	const sessaoCorretor = como("corretor");
	const { dados, contatos } = await locacao(sessaoCorretor, "Externo digitado QA");
	const nome = `Inquilina digitada ${faker.string.alphanumeric(8)}`;
	const digitada = parte({ id: "", nome }, { contato_id: null });
	const contrato = checked(
		await sessaoCorretor.post("/api/contratos", {
			dados: { ...dados, externo: true, locatarios: [digitada] },
		}),
		201,
		agreementWriteResponse,
	).dados;
	const id = presente(contrato.dados.locatarios[0]?.contato_id, "contato da inquilina");
	expect(id).not.toBe(contatos[1].id);
	const { rows } = await db.query<{ nome: string; privado: boolean }>(
		"SELECT nome, privado FROM contatos WHERE nome = $1",
		[nome],
	);
	expect(rows).toEqual([{ nome, privado: true }]);
	const semGarantia = { ...dados, externo: true, garantia: undefined, locatarios: [digitada] };
	const recusado = await sessaoCorretor.post("/api/contratos", { dados: semGarantia });
	expect(recusado.status).toBe(400);
});

test("CPF ou e-mail de outro contato na parte responde 409 com o nome, sem gravar nada", async () => {
	const gerente = como("gerente");
	const { dados, contatos } = await locacao(gerente, "Identidade QA");
	const [, locataria] = contatos;
	const cpf = gerarCpf();
	const email = `identidade.${faker.string.alphanumeric(8).toLowerCase()}@teste.example`;
	checked(
		await gerente.post("/api/contatos", { nome: `Identidade QA dono ${cpf}`, cpf, email }),
		201,
		contactWriteResponse,
	);
	const contarContratos = async () =>
		checked(await gerente.get("/api/contratos"), 200, agreementListResponse).dados.length;
	const antes = await contarContratos();
	const recusado = async (corpo: unknown) => {
		const resposta = await gerente.post("/api/contratos", { dados: corpo });
		expect(resposta.status, resposta.text).toBe(409);
		return parsed(resposta, failureEnvelope).mensagem;
	};

	// Contato existente cujo CPF vazio seria completado com o CPF de outro contato.
	expect(await recusado({ ...dados, locatarios: [parte(locataria, { cpf })] })).toBe(
		`O CPF de ${locataria.nome} já pertence a outro contato. Selecione esse contato no contrato.`,
	);
	// Pessoa nova no contrato com o e-mail de outro contato: o contato novo também não fica.
	const nova = `Identidade QA nova ${cpf}`;
	expect(
		await recusado({
			...dados,
			locatarios: [parte({ id: "", nome: nova }, { contato_id: null, email })],
		}),
	).toBe(`O e-mail de ${nova} já pertence a outro contato. Selecione esse contato no contrato.`);

	expect(await contarContratos()).toBe(antes);
	const ficha = checked(
		await gerente.get(`/api/contatos/${locataria.id}`),
		200,
		contactDetailResponse,
	).dados;
	expect(ficha.cpf ?? "").toBe("");
	const busca = checked(
		await gerente.get(`/api/contatos?busca=${encodeURIComponent(nova)}`),
		200,
		contactListResponse,
	).dados;
	expect(busca).toEqual([]);
});

test("exclusão de documento exige confirmação e gestão, isola arquivos e serializa exclusões", async () => {
	const gerente = como("gerente");
	const { dados } = await locacao(gerente, "Excluir documento QA");
	const contrato = checked(
		await gerente.post("/api/contratos", { dados }),
		201,
		agreementWriteResponse,
	).dados;
	const conteudo = pdf();
	const anexo = checked(
		await anexar(gerente, contrato.id, conteudo),
		201,
		agreementDocumentResponse,
	).dados;
	const guardado = presente(await objetoDe("contrato_documentos", "id", anexo.id), "objeto");
	expect(fs.readFileSync(guardado.arquivo)).toEqual(Buffer.from(conteudo));
	const url = `/api/contratos/${contrato.id}/documentos/${anexo.id}`;
	checked(await gerente.request("DELETE", url), 400, failureEnvelope);
	for (const perfil of PERFIS.filter(
		(perfil) => perfil !== "gerente" && perfil !== "administrador",
	))
		expect((await como(perfil).request("DELETE", `${url}?confirmar=true`)).status).toBe(403);
	checked(
		await gerente.request(
			"DELETE",
			`/api/contratos/${inexistente}/documentos/${anexo.id}?confirmar=true`,
		),
		404,
		failureEnvelope,
	);
	checked(
		await gerente.request(
			"DELETE",
			`/api/contratos/${contrato.id}/documentos/${inexistente}?confirmar=true`,
		),
		404,
		failureEnvelope,
	);
	const respostas = await Promise.all(
		[gerente, como("administrador")].map((status) =>
			status.request("DELETE", `${url}?confirmar=true`),
		),
	);
	expect(respostas.map((resposta) => resposta.status).sort()).toEqual([204, 404]);
	expect(
		checked(await gerente.get(`/api/contratos/${contrato.id}`), 200, agreementDetailResponse).dados
			.documentos,
	).toHaveLength(0);
	expect((await gerente.get(url)).status).toBe(404);
	expect(await objetoExiste(guardado.id)).toBe(false);
	expect(fs.existsSync(guardado.arquivo)).toBe(false);
	const segundo = checked(
		await anexar(gerente, contrato.id, pdf()),
		201,
		agreementDocumentResponse,
	).dados;
	expect(
		(
			await como("administrador").request(
				"DELETE",
				`/api/contratos/${contrato.id}/documentos/${segundo.id}?confirmar=true`,
			)
		).status,
	).toBe(204);
});

test("valor de administração editável preserva percentual e valida valores", async () => {
	const gerente = como("gerente");
	const { dados } = await locacao(gerente, "Taxa negociada QA");
	const contrato = checked(
		await gerente.post("/api/contratos", {
			dados: { ...dados, com_administracao: true, administracao_valor: "125.50" },
		}),
		201,
		agreementWriteResponse,
	).dados;
	const detalhe = checked(
		await gerente.get(`/api/contratos/${contrato.id}`),
		200,
		agreementDetailResponse,
	).dados;
	expect(detalhe.dados).toMatchObject({ administracao_valor: "125.50" });
	const lista = checked(
		await gerente.get("/api/contratos?modalidade=locacao"),
		200,
		agreementListResponse,
	).dados;
	expect(lista.find((item) => item.id === contrato.id)?.gestao).toMatchObject({
		administracao_percentual: "10",
		administracao_valor: "125.50",
	});
	for (const valor of ["-1", "abc", "Infinity", 12])
		checked(
			await gerente.put(`/api/contratos/${contrato.id}`, {
				versao: 1,
				dados: { ...dados, administracao_valor: valor },
			}),
			400,
			failureEnvelope,
		);
});

test("imóvel com contrato, mesmo excluído, não é excluído direto nem por pedido aprovado", async () => {
	const gerente = como("gerente");
	const { dados, imovel } = await locacao(gerente, "Exclusão bloqueada QA");
	const url = `/api/imoveis/${imovel.id}`;
	// Pedido feito antes do contrato: a aprovação ainda confere.
	expect((await gerente.put(url, { visivel_corretores: true })).status).toBe(200);
	const pedido = checked(
		await como("corretor").post(`${url}/solicitacoes-exclusao`, {}),
		201,
		createdIdResponse,
	).dados;
	const contrato = checked(
		await gerente.post("/api/contratos", { dados }),
		201,
		agreementWriteResponse,
	).dados;
	const mensagem = "Este imóvel tem contrato registrado e não pode ser excluído.";

	expect(checked(await gerente.delete(url), 409, failureEnvelope).mensagem).toBe(mensagem);
	expect(
		(await gerente.delete(`/api/contratos/${contrato.id}?versao=${String(contrato.versao)}`))
			.status,
	).toBe(204);
	expect(checked(await gerente.delete(url), 409, failureEnvelope).mensagem).toBe(mensagem);

	const revisao = await gerente.post(`/api/solicitacoes-exclusao/${pedido.id}/revisao`, {
		decisao: "aprovar",
	});
	expect(checked(revisao, 409, failureEnvelope).mensagem).toBe(mensagem);
	const { rows } = await db.query<{ status: string }>(
		"SELECT status FROM solicitacoes_exclusao WHERE id = $1",
		[pedido.id],
	);
	expect(rows).toEqual([{ status: "pendente" }]);
	expect((await gerente.get(url)).status).toBe(200);
});

test("pedir a exclusão de imóvel com contrato é recusado; o contrato só é citado a quem o vê", async () => {
	const corretor = como("corretor");
	const proprio = await locacao(corretor, "Exclusão recusada QA");
	const contrato = checked(
		await corretor.post("/api/contratos", { dados: proprio.dados }),
		201,
		agreementWriteResponse,
	).dados;
	const visto = checked(
		await corretor.post(`/api/imoveis/${proprio.imovel.id}/solicitacoes-exclusao`, {}),
		409,
		failureEnvelope,
	);
	expect(visto.mensagem).toBe(
		`Este imóvel tem o contrato “${contrato.titulo}” e não pode ser excluído.`,
	);
	expect(visto.contrato_existente).toEqual({ id: contrato.id, titulo: contrato.titulo });

	const gerente = como("gerente");
	const alheio = await locacao(gerente, "Contrato alheio QA");
	const url = `/api/imoveis/${alheio.imovel.id}`;
	expect((await gerente.put(url, { visivel_corretores: true })).status).toBe(200);
	const outro = checked(
		await gerente.post("/api/contratos", { dados: alheio.dados }),
		201,
		agreementWriteResponse,
	).dados;
	const neutra = "Este imóvel não pode ser excluído. Procure a gestão.";
	const conferirNeutra = async () => {
		const resposta = await corretor.post(`${url}/solicitacoes-exclusao`, {});
		expect(checked(resposta, 409, failureEnvelope).mensagem).toBe(neutra);
		// Corpo bruto: nada que revele o contrato.
		expect(Object.keys(JSON.parse(resposta.text) as object).sort()).toEqual([
			"mensagem",
			"sucesso",
		]);
	};
	await conferirNeutra();
	expect(
		(await gerente.delete(`/api/contratos/${outro.id}?versao=${String(outro.versao)}`)).status,
	).toBe(204);
	await conferirNeutra();
	const { rows } = await db.query<{ n: number }>(
		"SELECT count(*)::int AS n FROM solicitacoes_exclusao WHERE imovel_id = ANY($1::uuid[])",
		[[proprio.imovel.id, alheio.imovel.id]],
	);
	expect(rows).toEqual([{ n: 0 }]);
});
