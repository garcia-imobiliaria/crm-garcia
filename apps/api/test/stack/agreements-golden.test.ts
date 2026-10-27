import JSZip from "jszip";
import { expect, test } from "vitest";

import {
	agreementFileResponse,
	agreementSettingsResponse,
	agreementWriteResponse,
	contactWriteResponse,
	PERFIS,
} from "@crm/shared";
import { checked } from "@crm/testing";

import { como, novoImovel } from "../support/stack";

import type { Session } from "@crm/testing";

// Texto completo de cada Word gerado, comparado com arquivos de referência em `agreements-golden/`.
// Só usa a API por HTTP, com dados fixos, para rodar igual em qualquer versão do código e mostrar
// qualquer mudança no que o contrato diz. Atualizar uma referência (`vitest -u`) é uma mudança de
// contrato: confira o diff com quem cuida dos modelos.

const PASTA = "./agreements-golden";

/**
 * Plain text of a Word file: body, headers and footers, one paragraph per line.
 *
 * @param bytes - The `.docx` file.
 *
 * @returns The text, with XML entities decoded.
 */
async function textoDoWord(bytes: Uint8Array): Promise<string> {
	const zip = await JSZip.loadAsync(bytes);
	const partes = Object.keys(zip.files)
		.filter((nome) => /^word\/(document|header\d*|footer\d*)\.xml$/.test(nome))
		.sort();
	const textos = await Promise.all(
		partes.map(async (nome) => {
			const xml = (await zip.file(nome)?.async("string")) ?? "";
			const texto = xml
				.replaceAll("<w:tab/>", "\t")
				.replaceAll("<w:br/>", "\n")
				.replaceAll("</w:p>", "\n")
				.replaceAll(/<[^>]+>/g, "")
				.replaceAll("&lt;", "<")
				.replaceAll("&gt;", ">")
				.replaceAll("&quot;", '"')
				.replaceAll("&apos;", "'")
				.replaceAll("&amp;", "&");
			return `===== ${nome}\n${texto}`;
		}),
	);
	return textos.join("\n");
}

/**
 * Downloads a Word file and checks it is one.
 *
 * @param sessao - Session that downloads it.
 * @param caminho - Path under `/api`.
 *
 * @returns The document text.
 */
async function baixarTexto(sessao: Session, caminho: string): Promise<string> {
	const resposta = await sessao.get(caminho);
	expect(resposta.status, `${caminho}: ${resposta.text}`).toBe(200);
	return textoDoWord(resposta.bytes);
}

const contatos = new Map<string, { id: string; nome: string }>();

/**
 * Contact with a fixed name, created once per run: the agreement copies the party's CPF, phone and
 * e-mail into it, and the register refuses those on two contacts.
 *
 * @param sessao - Session that creates it.
 * @param nome - Contact name.
 *
 * @returns The contact.
 */
async function contato(sessao: Session, nome: string) {
	const existente = contatos.get(nome);
	if (existente) return existente;
	const criado = checked(
		await sessao.post("/api/contatos", { nome }),
		201,
		contactWriteResponse,
	).dados;
	contatos.set(nome, criado);
	return criado;
}

/**
 * Property with a fixed address, so documents that read it from the register stay stable.
 *
 * @param sessao - Session that registers it.
 *
 * @returns The property.
 */
function imovelFixo(sessao: Session) {
	return novoImovel(sessao, {
		logradouro: "Rua Golden",
		numero: "100",
		complemento: "Apto 201",
		bairro: "Tambaú",
		cidade: "João Pessoa",
		estado: "PB",
		cep: "58039-000",
	});
}

/**
 * Natural person party with every qualification field filled.
 *
 * @param contatoId - Contact behind the party.
 * @param nome - Name.
 * @param cpf - CPF digits.
 * @param extra - Fields that replace the defaults.
 *
 * @returns The party.
 */
function pessoaFisica(
	contatoId: string,
	nome: string,
	cpf: string,
	extra: Record<string, unknown> = {},
) {
	return {
		contato_id: contatoId,
		nome,
		tipo_pessoa: "fisica",
		tratamento: "feminino",
		cpf,
		rg: `12${cpf.slice(-5)}`,
		orgao_expedidor: "SSP/PB",
		cnpj: "",
		representante: "",
		nacionalidade: "brasileira",
		estado_civil: "solteira",
		profissao: "professora",
		telefone: cpf ? `(83) 98${cpf.slice(-3)}-${cpf.slice(-4)}` : "",
		email: cpf ? `golden${cpf.slice(-2)}@example.com` : "",
		endereco: "Rua das Referências, 10, Manaíra, João Pessoa/PB",
		conjuge: null,
		...extra,
	};
}

/**
 * Current agreement settings.
 *
 * @returns Settings and version.
 */
async function configuracao() {
	return checked(
		await como("gerente").get("/api/contratos/configuracao"),
		200,
		agreementSettingsResponse,
	).dados;
}

/**
 * Rental with fixed data for one guarantee, on a new property with new contacts.
 *
 * @param sessao - Session that owns property and contacts.
 * @param garantia - Guarantee.
 *
 * @returns The data to send and the landlord contact.
 */
async function locacao(sessao: Session, garantia: "fiador" | "seguro" | "caucao") {
	const padrao = await configuracao();
	const imovel = await imovelFixo(sessao);
	const locadora = await contato(sessao, "Golden locadora");
	const locataria = await contato(sessao, "Golden locatária");
	const fiadora = await contato(sessao, "Golden fiadora");
	const conjuge = await contato(sessao, "Golden cônjuge");
	const clausula = {
		fiador: padrao.dados.clausula_fiador,
		seguro: padrao.dados.clausula_seguro,
		caucao: padrao.dados.clausula_caucao,
	}[garantia];
	return {
		locadora,
		dados: {
			modalidade: "locacao",
			imovel_id: imovel.id,
			titulo: `Golden ${garantia}`,
			garantia,
			locadores: [
				pessoaFisica(locadora.id, locadora.nome, "71000000001", {
					estado_civil: "casada",
					conjuge: {
						...pessoaFisica(conjuge.id, conjuge.nome, "71000000002"),
						tratamento: "masculino",
						estado_civil: "casado",
						profissao: "engenheiro",
					},
				}),
			],
			locatarios: [
				{
					...pessoaFisica(locataria.id, locataria.nome, ""),
					nacionalidade: "",
					estado_civil: "",
					profissao: "",
					endereco: "Avenida Empresarial, 500, Centro, João Pessoa/PB",
					telefone: "(83) 3222-0001",
					email: "empresa.golden@example.com",
					tipo_pessoa: "juridica",
					tratamento: "feminino",
					cnpj: "11222333000181",
					representante: "Golden representante, CPF 710.000.000-03",
					rg: "",
					orgao_expedidor: "",
				},
			],
			fiadores:
				garantia === "fiador" ? [pessoaFisica(fiadora.id, fiadora.nome, "71000000004")] : [],
			testemunhas: [
				{ nome: "Golden testemunha um", cpf: "71000000005" },
				{ nome: "Golden testemunha dois", cpf: "71000000006" },
			],
			endereco_imovel: "Rua Golden, 100, Apto 201, Tambaú, João Pessoa/PB",
			descricao_imovel: "Apartamento com dois quartos e uma vaga",
			uso: "Residencial",
			encargos: "IPTU e taxa de lixo",
			pagamento: "pix",
			indice_reajuste: "IPCA",
			garantia_descricao: garantia === "caucao" ? "Depósito em conta da imobiliária" : "",
			garantia_valor: garantia === "caucao" ? "4500.00" : "",
			clausula_garantia: clausula,
			clausulas:
				"O locatário pode instalar ar-condicionado.\n\nAnimais de pequeno porte são permitidos.",
			cidade_assinatura: "João Pessoa",
			inicio: "2026-11-01",
			fim: "2029-10-31",
			assinatura: "2026-10-28",
			vencimento: "2026-12-05",
			aluguel: "2345.67",
			condominio: "450.00",
			condominio_incluso: garantia === "seguro",
			agua_inclusa: garantia === "caucao",
			gas_incluso: false,
			padroes: { multa_atraso: "10", juros_mensal: "1", multa_rescisao: "3" },
			configuracao_versao: padrao.versao,
		},
	};
}

for (const garantia of ["fiador", "seguro", "caucao"] as const) {
	test(`locação com ${garantia}: texto completo do Word`, async () => {
		const gerente = como("gerente");
		const { dados } = await locacao(gerente, garantia);
		const contrato = checked(
			await gerente.post("/api/contratos", { dados }),
			201,
			agreementWriteResponse,
		).dados;
		await expect(
			await baixarTexto(gerente, `/api/contratos/${contrato.id}/baixar/docx`),
		).toMatchFileSnapshot(`${PASTA}/locacao-${garantia}.txt`);
	});
}

test("locação: a primeira versão continua com o texto dela depois de alterada", async () => {
	const gerente = como("gerente");
	const { dados } = await locacao(gerente, "fiador");
	const contrato = checked(
		await gerente.post("/api/contratos", { dados }),
		201,
		agreementWriteResponse,
	).dados;
	checked(
		await gerente.put(`/api/contratos/${contrato.id}`, {
			dados: { ...dados, aluguel: "2500.00", fim: "2028-10-31" },
			versao: contrato.versao,
		}),
		200,
		agreementWriteResponse,
	);
	await expect(
		await baixarTexto(gerente, `/api/contratos/${contrato.id}/baixar/docx`),
	).toMatchFileSnapshot(`${PASTA}/locacao-versao-2.txt`);
	// Mesmos dados e nomes da locação com fiador: a versão 1 tem exatamente aquele texto.
	await expect(
		await baixarTexto(gerente, `/api/contratos/${contrato.id}/baixar/docx?versao=1`),
	).toMatchFileSnapshot(`${PASTA}/locacao-fiador.txt`);
});

test("administração de locação: texto completo do Word", async () => {
	const gerente = como("gerente");
	const { dados, locadora } = await locacao(gerente, "caucao");
	checked(
		await gerente.put(`/api/contatos/${locadora.id}`, {
			nome: locadora.nome,
			dados_bancarios: {
				banco: "Banco Golden",
				agencia: "0001",
				conta: "12345-6",
				tipo: "corrente",
				titular: locadora.nome,
				documento: "71000000001",
			},
		}),
		200,
		contactWriteResponse,
	);
	const contrato = checked(
		await gerente.post("/api/contratos", { dados: { ...dados, com_administracao: true } }),
		201,
		agreementWriteResponse,
	).dados;
	const assinatura = contrato.dados.administracao?.assinatura ?? "";
	expect(assinatura).toMatch(/^\d{4}-\d{2}-\d{2}$/);
	// A administração é assinada no dia em que é gerada: a data do dia (e por extenso) sai da referência.
	const [ano, mes, dia] = assinatura.split("-");
	const texto = (
		await baixarTexto(gerente, `/api/contratos/${contrato.id}/baixar/docx?tipo=administracao`)
	).replaceAll(
		new RegExp(String.raw`${dia ?? ""}/${mes ?? ""}/${ano ?? ""}( \([^)]*\))?`, "g"),
		"<DATA DA ASSINATURA>",
	);
	await expect(texto).toMatchFileSnapshot(`${PASTA}/administracao.txt`);
});

test("compra e venda de herdeiros: texto completo do Word", async () => {
	const gerente = como("gerente");
	const imovel = await imovelFixo(gerente);
	const vendedora = await contato(gerente, "Golden vendedora");
	const compradora = await contato(gerente, "Golden compradora");
	const dados = {
		modalidade: "venda",
		titulo: "Golden venda",
		imovel_id: imovel.id,
		locadores: [pessoaFisica(vendedora.id, vendedora.nome, "71000000007")],
		locatarios: [
			pessoaFisica(compradora.id, compradora.nome, "71000000008", { tratamento: "masculino" }),
		],
		aluguel: "350000.00",
		inicio: "2026-11-03",
		assinatura: "2026-11-03",
		cidade_assinatura: "João Pessoa",
		venda: {
			falecidos: "Golden falecido, CPF 710.000.000-09",
			descricao_imovel: "Rua Golden, 100, Apto 201, matrícula 98765 do 1º Registro",
			sinal: "70000.00",
			comissao: "17500.00",
			comissao_vendedores: "17500.00",
			distribuicao_sinal: "Golden vendedora — 100% — R$ 52.500,00",
			contas: "Golden vendedora — Banco Golden, agência 0001, conta 12345-6",
			saldo: "280000.00",
			distribuicao_saldo: "Golden vendedora — 100% — R$ 280.000,00",
			prazo_posse: "45",
		},
	};
	const contrato = checked(
		await gerente.post("/api/contratos", { dados }),
		201,
		agreementWriteResponse,
	).dados;
	await expect(
		await baixarTexto(gerente, `/api/contratos/${contrato.id}/baixar/docx`),
	).toMatchFileSnapshot(`${PASTA}/venda-herdeiros.txt`);
});

for (const [modalidade, garantia] of [
	["locacao", "fiador"],
	["locacao", "seguro"],
	["locacao", "caucao"],
	["venda", ""],
] as const) {
	test(`modelo base ${modalidade} ${garantia}: texto completo do Word`, async () => {
		const consulta = new URLSearchParams({ modalidade, garantia }).toString();
		await expect(
			await baixarTexto(como("gerente"), `/api/contratos/modelo-base?${consulta}`),
		).toMatchFileSnapshot(
			`${PASTA}/modelo-base-${modalidade}${garantia ? `-${garantia}` : ""}.txt`,
		);
	});
}

const CABECALHOS = [
	"content-type",
	"content-disposition",
	"cache-control",
	"x-content-type-options",
	"content-security-policy",
] as const;

test("downloads: cabeçalhos e status por perfil como o painel responde", async () => {
	const gerente = como("gerente");
	const { dados, locadora } = await locacao(gerente, "caucao");
	checked(
		await gerente.put(`/api/contatos/${locadora.id}`, {
			nome: locadora.nome,
			dados_bancarios: {
				banco: "Banco Golden",
				agencia: "0001",
				conta: "12345-6",
				tipo: "corrente",
				titular: locadora.nome,
				documento: "71000000001",
			},
		}),
		200,
		contactWriteResponse,
	);
	const contrato = checked(
		await gerente.post("/api/contratos", {
			dados: { ...dados, titulo: "Golden downloads", com_administracao: true },
		}),
		201,
		agreementWriteResponse,
	).dados;
	const arquivo = checked(
		await gerente.request("POST", `/api/contratos/${contrato.id}/documentos`, {
			body: new TextEncoder().encode("%PDF-1.4\n%%EOF\n"),
			contentType: "application/pdf",
			headers: { "X-File-Name": encodeURIComponent("Contrato assinado.pdf") },
		}),
		201,
		agreementFileResponse,
	).dados;
	const base = `/api/contratos/${contrato.id}`;
	const rotas = {
		word: `${base}/baixar/docx`,
		wordVersao1: `${base}/baixar/docx?versao=1`,
		pdf: `${base}/baixar/pdf`,
		pdfVisualizar: `${base}/baixar/pdf?visualizar=1`,
		administracao: `${base}/baixar/docx?tipo=administracao`,
		anexo: `${base}/documentos/${arquivo.id}`,
		anexoVisualizar: `${base}/documentos/${arquivo.id}?visualizar=1`,
		modeloBase: "/api/contratos/modelo-base?modalidade=locacao&garantia=fiador",
	};
	const cabecalhos: Record<string, Record<string, string | null>> = {};
	const status: Record<string, Record<string, number>> = {};
	for (const [nome, caminho] of Object.entries(rotas)) {
		const resposta = await gerente.get(caminho);
		expect(resposta.status, `${nome}: ${resposta.text}`).toBe(200);
		cabecalhos[nome] = Object.fromEntries(
			CABECALHOS.map((cabecalho) => [cabecalho, resposta.headers.get(cabecalho)]),
		);
		status[nome] = {};
		for (const perfil of PERFIS) status[nome][perfil] = (await como(perfil).get(caminho)).status;
	}
	await expect(`${JSON.stringify({ cabecalhos, status }, null, "\t")}\n`).toMatchFileSnapshot(
		`${PASTA}/downloads.json`,
	);
});
