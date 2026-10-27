import { readFile } from "node:fs/promises";
import path from "node:path";

import { DOMParser, XMLSerializer } from "@xmldom/xmldom";
import JSZip from "jszip";

import { AGREEMENT_SIGNING_CITY } from "@crm/shared";

import * as contatosRepositorio from "../contatos/repositorio";
import * as imoveisRepositorio from "../imoveis/repositorio";

import { dataLonga, dinheiro } from "./extensoContrato";
import { ajustarCabecalhos, manterAssinaturas } from "./layoutDocx";
import { concordancia } from "./participantesContrato";
import { documento } from "./qualificacaoContrato";
import { ErroContrato } from "./validacaoContrato";

import type { Banco } from "@crm/database";
import type {
	AdministrationData,
	AgreementData,
	AgreementParty,
	ExternalData,
	LeaseData,
} from "@crm/shared";

const NAMESPACE_WORD = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";

/** Contact as the administration snapshot reads it. */
type ContatoQualificado = NonNullable<
	Awaited<ReturnType<typeof contatosRepositorio.contatoQualificado>>
>;

/**
 * Captures registry data once, within the transaction that saves a rental version.
 *
 * @param banco - The saving transaction.
 * @param dados - Validated agreement data.
 *
 * @returns The snapshot, or `null` when the agreement has no administration.
 */
export async function capturarAdministracao(
	banco: Banco,
	dados: AgreementData,
): Promise<AdministrationData | null> {
	if (dados.modalidade !== "locacao" || !dados.com_administracao) return null;
	// Locação gerada, ou externa com os dados completos da locação: vale o que está no contrato.
	if (!dados.externo || "garantia" in dados)
		return {
			locadores: await capturarLocadoresDoContrato(banco, dados.imovel_id, dados.locadores),
			aluguel: dados.aluguel,
			endereco_imovel: dados.endereco_imovel,
			uso: dados.uso,
			assinatura: dados.assinatura,
			cidade_assinatura: dados.cidade_assinatura,
			testemunhas: dados.testemunhas,
		};
	const imovel = await imoveisRepositorio.buscarImovel(banco, dados.imovel_id);
	return {
		locadores: await capturarLocadoresDoCadastro(banco, dados.imovel_id, dados.locadores),
		aluguel: dados.aluguel,
		endereco_imovel: [
			[imovel?.logradouro, imovel?.numero, imovel?.complemento].filter(Boolean).join(", "),
			imovel?.bairro,
			imovel?.cidade,
			imovel?.estado,
			imovel?.cep,
		]
			.filter(Boolean)
			.join(", "),
		uso: "",
		assinatura: new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Sao_Paulo" }).format(
			new Date(),
		),
		cidade_assinatura: AGREEMENT_SIGNING_CITY,
		testemunhas: [],
	};
}

/**
 * Reads the contact behind an agreement party.
 *
 * @param banco - The saving transaction.
 * @param contatoId - Contact id of the party.
 *
 * @returns The contact.
 */
async function buscarContato(banco: Banco, contatoId: string | null): Promise<ContatoQualificado> {
	const contato =
		contatoId ? await contatosRepositorio.contatoQualificado(banco, contatoId) : undefined;
	if (!contato) throw new ErroContrato("Proprietário não encontrado.", 404);
	return contato;
}

/**
 * Bank details and share of one owner: transfer is the default way to pay the owner.
 *
 * @param banco - The saving transaction.
 * @param imovelId - Property of the agreement.
 * @param contato - Owner contact.
 *
 * @returns The owner's bank details and share of the property.
 */
async function repasseDe(banco: Banco, imovelId: string, contato: ContatoQualificado) {
	return {
		banco: {
			...contato.dados_bancarios,
			repasse_metodo: contato.dados_bancarios.repasse_metodo || "transferencia",
		},
		percentual: await imoveisRepositorio.percentualDoProprietario(banco, imovelId, contato.id),
	};
}

/**
 * Generated rental: the owners keep the qualification typed in the agreement; only the bank
 * details and the share come from the registry.
 *
 * @param banco - The saving transaction.
 * @param imovelId - Property of the agreement.
 * @param locadores - Owners of the agreement.
 *
 * @returns The owners of the snapshot.
 */
async function capturarLocadoresDoContrato(
	banco: Banco,
	imovelId: string,
	locadores: LeaseData["locadores"],
): Promise<AdministrationData["locadores"]> {
	const capturados: AdministrationData["locadores"] = [];
	for (const locador of locadores) {
		const contato = await buscarContato(banco, locador.contato_id);
		capturados.push({ pessoa: { ...locador }, ...(await repasseDe(banco, imovelId, contato)) });
	}
	return capturados;
}

/**
 * External rental: the owners and their linked spouses are qualified from the registry.
 *
 * @param banco - The saving transaction.
 * @param imovelId - Property of the agreement.
 * @param locadores - Owners of the agreement.
 *
 * @returns The owners of the snapshot.
 */
async function capturarLocadoresDoCadastro(
	banco: Banco,
	imovelId: string,
	locadores: ExternalData["locadores"],
): Promise<AdministrationData["locadores"]> {
	const capturados: AdministrationData["locadores"] = [];
	for (const locador of locadores) {
		const contato = await buscarContato(banco, locador.contato_id);
		const pessoa = pessoaDoContato(contato);
		const parceiro = await contatosRepositorio.conjugeDe(banco, contato.id);
		const conjuge =
			parceiro ? await contatosRepositorio.contatoQualificado(banco, parceiro) : undefined;
		if (conjuge) pessoa.conjuge = pessoaDoContato(conjuge);
		capturados.push({ pessoa, ...(await repasseDe(banco, imovelId, contato)) });
	}
	return capturados;
}

/**
 * Maps a registry contact into the immutable administration qualification.
 *
 * @param contato - Contact row.
 *
 * @returns The party as the administration document qualifies it.
 */
function pessoaDoContato(contato: ContatoQualificado): AgreementParty {
	const endereco = [
		contato.endereco.logradouro,
		contato.endereco.numero,
		contato.endereco.complemento,
		contato.endereco.bairro,
		contato.endereco.cidade,
		contato.endereco.estado,
		contato.endereco.cep,
		contato.endereco.pais,
	]
		.filter(Boolean)
		.join(", ");
	return {
		contato_id: contato.id,
		nome: contato.nome,
		// Sem tipo gravado vale o padrão do cadastro: pessoa física.
		tipo_pessoa: contato.tipo_pessoa === "juridica" ? "juridica" : "fisica",
		tratamento:
			contato.tipo_pessoa === "juridica" ? "feminino"
			: contato.sexo === "masculino" || contato.sexo === "feminino" ? contato.sexo
			: "",
		cpf: contato.cpf ?? "",
		cnpj: contato.cnpj ?? "",
		rg: contato.rg ?? "",
		orgao_expedidor: contato.orgao_expedidor ?? "",
		representante: "",
		nacionalidade: contato.nacionalidade ?? "",
		estado_civil: contato.estado_civil ?? "",
		profissao: contato.profissao ?? "",
		telefone: contato.telefone ?? "",
		email: contato.email ?? "",
		endereco,
		conjuge: null,
	};
}

/**
 * Replaces text inside an existing paragraph while retaining its paragraph/run style.
 *
 * @param paragrafo - Paragraph element (`w:p`).
 * @param conteudo - New text.
 */
function substituirTexto(paragrafo: Element, conteudo: string) {
	const documentoXml = paragrafo.ownerDocument;
	const runOriginal = paragrafo.getElementsByTagNameNS(NAMESPACE_WORD, "r")[0];
	const run = documentoXml.createElementNS(NAMESPACE_WORD, "w:r");
	const estilo = runOriginal?.getElementsByTagNameNS(NAMESPACE_WORD, "rPr")[0];
	if (estilo) run.appendChild(estilo.cloneNode(true));
	for (const filho of Array.from(paragrafo.childNodes))
		if (filho.nodeName !== "w:pPr") paragrafo.removeChild(filho);
	const noTexto = documentoXml.createElementNS(NAMESPACE_WORD, "w:t");
	noTexto.setAttribute("xml:space", "preserve");
	noTexto.appendChild(documentoXml.createTextNode(conteudo));
	run.appendChild(noTexto);
	paragrafo.appendChild(run);
}

/**
 * Direct Word children of an element with the given local name.
 *
 * @param pai - Parent element.
 * @param nome - Local name, such as `p` or `tbl`.
 *
 * @returns The matching children, in document order.
 */
function filhos(pai: Element, nome: string): Element[] {
	return Array.from(pai.childNodes).filter(
		(nodo): nodo is Element =>
			nodo.nodeType === 1 &&
			(nodo as Element).localName === nome &&
			(nodo as Element).namespaceURI === NAMESPACE_WORD,
	);
}

/**
 * Deep copy of an element, kept as an element.
 *
 * @param original - Element to copy.
 *
 * @returns The copy, not yet in the document.
 */
function clonarElemento(original: Element): Element {
	return original.cloneNode(true) as Element;
}

/** Como cada forma de repasse aparece no contrato. */
const ROTULOS_REPASSE: Record<string, string> = {
	transferencia: "Transferência bancária",
	pix: "Pix",
	dinheiro: "Dinheiro",
	cheque: "Cheque",
	boleto: "Boleto",
};

/**
 * Loads the agency's administration model.
 *
 * @returns The package and the parsed main document.
 */
async function abrirModelo() {
	const zip = await JSZip.loadAsync(
		await readFile(path.resolve(import.meta.dirname, "../../modelos/contratos/administracao.docx")),
	);
	const arquivoDocumento = zip.file("word/document.xml");
	if (!arquivoDocumento) throw new Error("Modelo de administração sem word/document.xml.");
	const documentoXml = new DOMParser().parseFromString(
		await arquivoDocumento.async("string"),
		"application/xml",
	);
	const [corpo] = Array.from(documentoXml.getElementsByTagNameNS(NAMESPACE_WORD, "body"));
	if (!corpo) throw new Error("Modelo de administração sem corpo.");
	const paragrafos = filhos(corpo, "p");
	const paragrafo = (numero: number) => {
		const encontrado = paragrafos[numero];
		if (!encontrado) throw new Error(`Modelo de administração sem o parágrafo ${String(numero)}.`);
		return encontrado;
	};
	return { zip, documentoXml, corpo, paragrafos, paragrafo };
}

/**
 * Text of a paragraph, joined from its runs.
 *
 * @param elemento - Paragraph or run.
 *
 * @returns The text.
 */
function textoDe(elemento: Element): string {
	return Array.from(elemento.getElementsByTagNameNS(NAMESPACE_WORD, "t"))
		.map((noTexto) => noTexto.textContent ?? "")
		.join("");
}

/**
 * Finishes the document: highlights open fields, fixes the header and keeps signatures together.
 *
 * @param modelo - The opened model.
 * @param modelo.zip - Package.
 * @param modelo.documentoXml - Main document.
 *
 * @returns The DOCX.
 */
async function concluir({ zip, documentoXml }: { zip: JSZip; documentoXml: Document }) {
	destacarCampos(documentoXml);
	await ajustarCabecalhos(zip, documentoXml);
	manterAssinaturas(documentoXml);
	zip.file("word/document.xml", new XMLSerializer().serializeToString(documentoXml));
	return zip.generateAsync({ type: "nodebuffer" });
}

/**
 * Generates the administration document from the untouched agency model.
 *
 * @param administracao - Administration snapshot of the agreement version.
 * @param opcoes - Generation options.
 * @param opcoes.minuta - Draft for review: missing payment data stays as a red field instead of
 * blocking the document.
 *
 * @returns The filled DOCX.
 */
export async function wordAdministracao(
	administracao: AdministrationData,
	opcoes: { minuta?: boolean } = {},
): Promise<Buffer> {
	if (
		!administracao.locadores.length ||
		!administracao.endereco_imovel ||
		!administracao.assinatura ||
		!administracao.aluguel
	)
		throw new ErroContrato(
			"Complete proprietários, endereço, aluguel e assinatura para gerar a administração.",
			422,
		);
	for (const { pessoa, banco } of administracao.locadores) {
		const metodo = banco.repasse_metodo || administracao.repasse_metodo || "transferencia";
		if (!pessoa.nome || !pessoa.tratamento || !(pessoa.cpf || pessoa.cnpj))
			throw new ErroContrato("Complete nome, sexo e CPF/CNPJ dos proprietários no contato.", 422);
		if (
			!opcoes.minuta &&
			metodo === "transferencia" &&
			(!banco.banco || !banco.agencia || !banco.conta || !banco.tipo)
		)
			throw new ErroContrato(
				`Complete os dados bancários de repasse de ${pessoa.nome} no contato e salve novamente o contrato.`,
				422,
			);
		if (!opcoes.minuta && metodo === "pix" && !banco.pix)
			throw new ErroContrato(
				`Complete a chave Pix de repasse de ${pessoa.nome} no contato e salve novamente o contrato.`,
				422,
			);
	}
	const modelo = await abrirModelo();
	const { corpo, paragrafo } = modelo;
	const substituir = (numero: number, conteudo: string) => {
		substituirTexto(paragrafo(numero), conteudo);
	};

	const papel = concordancia(
		"locador",
		administracao.locadores.map((locador) => locador.pessoa),
	);
	substituir(14, `II – ${papel.termo.toUpperCase()}:`);
	// Blocos completos e separados por proprietário, com a tipografia original.
	const qualificacao = clonarElemento(paragrafo(16));
	for (const [posicao, { pessoa }] of administracao.locadores.entries()) {
		const conjuge = pessoa.conjuge;
		inserirBloco(
			corpo,
			paragrafo(16),
			qualificacao,
			[
				`Nome: ${pessoa.nome}${conjuge ? `; Cônjuge: ${conjuge.nome}` : ""}`,
				`Nacionalidade: ${pessoa.nacionalidade || "[NACIONALIDADE]"}${conjuge ? `; ${conjuge.nacionalidade || "[NACIONALIDADE DO CÔNJUGE]"}` : ""}`,
				`Estado civil: ${pessoa.estado_civil || "[ESTADO CIVIL]"}`,
				`Profissão: ${pessoa.profissao || "[PROFISSÃO]"}`,
				`Endereço: ${pessoa.endereco || "[ENDEREÇO COMPLETO DO LOCADOR]"}`,
				`Telefone: ${pessoa.telefone || "[TELEFONE DO LOCADOR]"}`,
				`${documento(pessoa)}${conjuge ? `; ${documento(conjuge)}` : ""}`,
			],
			{ espacoAntes: posicao > 0, negrito: true },
		);
	}
	for (const numero of [16, 17, 18]) corpo.removeChild(paragrafo(numero));
	substituir(22, administracao.endereco_imovel);
	substituir(26, `ALUGUEL: ${dinheiro(administracao.aluguel)}.`);
	dadosEmNegrito(paragrafo(26));
	atributo(elemento(elemento(paragrafo(28), "pPr"), "keepNext"), "val", "1");
	const modeloRepasse = clonarElemento(paragrafo(29));
	for (const [posicao, { pessoa, banco, percentual }] of administracao.locadores.entries()) {
		const metodo = banco.repasse_metodo || administracao.repasse_metodo || "transferencia";
		const participacao =
			percentual !== null && percentual !== undefined && Number.isFinite(Number(percentual)) ?
				new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 }).format(Number(percentual))
			:	"[PERCENTUAL DE REPASSE]";
		const linhas = [
			`${pessoa.nome} - ${participacao}%`,
			`Forma de repasse: ${ROTULOS_REPASSE[metodo] ?? metodo}`,
		];
		if (metodo === "pix") linhas.push(`Chave Pix: ${banco.pix || "[CHAVE PIX]"}`);
		if (metodo === "transferencia")
			linhas.push(
				`Banco: ${banco.banco || "[BANCO]"}`,
				`Agência: ${banco.agencia || "[AGÊNCIA]"}`,
				`Conta ${banco.tipo || "[TIPO DA CONTA]"}: ${banco.conta || "[NÚMERO DA CONTA]"}`,
			);
		inserirBloco(corpo, paragrafo(29), modeloRepasse, linhas, { espacoAntes: posicao > 0 });
	}
	for (const numero of [29, 30, 31, 32, 33]) corpo.removeChild(paragrafo(numero));
	substituir(36, `Uso ou Finalidade: ${administracao.uso || "Conforme contrato de locação"}`);
	dadosEmNegrito(paragrafo(36));
	substituir(
		49,
		textoDe(paragrafo(49)).replace(
			/R\$\s*xx\s*\(xx por extenso\)/i,
			dinheiro(administracao.aluguel),
		),
	);
	substituir(75, `${administracao.cidade_assinatura}, ${dataLonga(administracao.assinatura)}.`);
	formatarData(paragrafo(75));
	await assinaturasLocacao(
		modelo.documentoXml,
		paragrafo(75),
		administracao.locadores.map(({ pessoa }) => [
			{
				nome: `${pessoa.nome} (${concordancia("locador", [pessoa]).termo})`,
				documento: documento(pessoa),
			},
			...(pessoa.conjuge ?
				[{ nome: `${pessoa.conjuge.nome} (Cônjuge)`, documento: documento(pessoa.conjuge) }]
			:	[]),
		]),
		administracao.testemunhas.map((testemunha) => ({
			nome: `${testemunha.nome} (Testemunha)`,
			documento: testemunha.cpf ? `CPF: ${testemunha.cpf}` : "CPF:",
		})),
	);
	return concluir(modelo);
}

/**
 * Editable base of the administration agreement, from the agency's original, without registry
 * data.
 *
 * @returns The DOCX.
 */
export async function wordAdministracaoBase(): Promise<Buffer> {
	const modelo = await abrirModelo();
	const { corpo, paragrafo } = modelo;
	const valores: Record<number, string> = {
		14: "II – LOCADOR(A):",
		16: "Nome: [NOME COMPLETO DO PROPRIETÁRIO]",
		17: "Nacionalidade: [NACIONALIDADE DO PROPRIETÁRIO]",
		18: "CPF/CNPJ: [CPF OU CNPJ DO PROPRIETÁRIO]",
		22: "[ENDEREÇO COMPLETO DO IMÓVEL]",
		26: "ALUGUEL: R$ [VALOR DO ALUGUEL] ([VALOR DO ALUGUEL POR EXTENSO]).",
		29: "Agência: [AGÊNCIA]",
		30: "Conta [TIPO DA CONTA]: [NÚMERO DA CONTA]",
		31: "[BANCO]",
		32: "[NOME COMPLETO DO TITULAR]",
		33: "CPF/CNPJ: [DOCUMENTO DO TITULAR]",
		36: "Uso ou Finalidade: [RESIDENCIAL OU COMERCIAL]",
		75: "[CIDADE], [DATA DA ASSINATURA POR EXTENSO].",
	};
	for (const [numero, conteudo] of Object.entries(valores))
		substituirTexto(paragrafo(Number(numero)), conteudo);
	substituirTexto(
		paragrafo(49),
		textoDe(paragrafo(49)).replace(
			/R\$\s*xx\s*\(xx por extenso\)/i,
			"R$ [VALOR DO ALUGUEL] ([VALOR DO ALUGUEL POR EXTENSO])",
		),
	);
	for (const [posicaoTabela, tabela] of Array.from(
		modelo.documentoXml.getElementsByTagNameNS(NAMESPACE_WORD, "tbl"),
	).entries())
		for (const linha of Array.from(tabela.getElementsByTagNameNS(NAMESPACE_WORD, "p"))) {
			const conteudo = textoDe(linha);
			if (/nome completo/i.test(conteudo))
				substituirTexto(
					linha,
					posicaoTabela === 0 ? "[NOME COMPLETO DO PROPRIETÁRIO]" : "[NOME COMPLETO DA TESTEMUNHA]",
				);
			else if (/CPF: ?cpf/i.test(conteudo))
				substituirTexto(
					linha,
					posicaoTabela === 0 ? "CPF: [CPF DO PROPRIETÁRIO]" : "CPF: [CPF DA TESTEMUNHA]",
				);
		}
	inserirBloco(
		corpo,
		paragrafo(18),
		paragrafo(16),
		[
			"Estado civil: [ESTADO CIVIL]",
			"Profissão: [PROFISSÃO]",
			"Endereço: [ENDEREÇO COMPLETO DO LOCADOR]",
			"Telefone: [TELEFONE DO LOCADOR]",
		],
		{ negrito: true },
	);
	for (const numero of [16, 17, 18, 26, 29, 30, 31, 36]) dadosEmNegrito(paragrafo(numero));
	for (const numero of [32, 33]) corpo.removeChild(paragrafo(numero));
	inserirBloco(corpo, paragrafo(29), paragrafo(29), [
		"[NOME COMPLETO DO PROPRIETÁRIO] - [PERCENTUAL DE REPASSE]%",
		"Forma de repasse: [MÉTODO DE REPASSE]",
		"Chave Pix: [CHAVE PIX SE O REPASSE FOR PIX; REMOVER DADOS BANCÁRIOS NESSA OPÇÃO]",
	]);
	formatarData(paragrafo(75));
	await assinaturasLocacao(
		modelo.documentoXml,
		paragrafo(75),
		[
			[
				{ nome: "[NOME COMPLETO DO PROPRIETÁRIO]", documento: "CPF: [CPF DO PROPRIETÁRIO]" },
				{ nome: "[NOME DO CÔNJUGE SE HOUVER]", documento: "CPF: [CPF DO CÔNJUGE]" },
			],
		],
		[1, 2].map(() => ({
			nome: "[NOME COMPLETO DA TESTEMUNHA] (Testemunha)",
			documento: "CPF: [CPF DA TESTEMUNHA]",
		})),
	);
	return concluir(modelo);
}

/**
 * Pinta de vermelho os campos `[ASSIM]` ainda por preencher, sem mudar valores conhecidos nem a
 * tipografia do modelo.
 *
 * @param documentoXml - Main document.
 */
function destacarCampos(documentoXml: Document) {
	for (const run of Array.from(documentoXml.getElementsByTagNameNS(NAMESPACE_WORD, "r"))) {
		const conteudo = textoDe(run);
		const pai = run.parentNode;
		if (!conteudo.includes("[") || !pai) continue;
		for (const parte of conteudo.split(/(\[[^\]]+\])/).filter(Boolean)) {
			const novo = clonarElemento(run);
			for (const filho of Array.from(novo.childNodes))
				if (filho.nodeName !== "w:rPr") novo.removeChild(filho);
			const estilo = elemento(novo, "rPr");
			if (parte.startsWith("[")) {
				for (const cor of Array.from(estilo.getElementsByTagNameNS(NAMESPACE_WORD, "color")))
					estilo.removeChild(cor);
				const cor = documentoXml.createElementNS(NAMESPACE_WORD, "w:color");
				cor.setAttribute("w:val", "FF0000");
				estilo.appendChild(cor);
			}
			const noTexto = documentoXml.createElementNS(NAMESPACE_WORD, "w:t");
			noTexto.setAttribute("xml:space", "preserve");
			noTexto.appendChild(documentoXml.createTextNode(parte));
			novo.appendChild(noTexto);
			pai.insertBefore(novo, run);
		}
		pai.removeChild(run);
	}
}

/**
 * Filho direto do Word com o nome dado, criado quando não existe (`pPr` e `rPr` no início).
 *
 * @param pai - Elemento pai.
 * @param nome - Nome local.
 *
 * @returns O filho.
 */
function elemento(pai: Element, nome: string): Element {
	const [existente] = filhos(pai, nome);
	if (existente) return existente;
	const criado = pai.ownerDocument.createElementNS(NAMESPACE_WORD, `w:${nome}`);
	if (nome === "pPr" || nome === "rPr") pai.insertBefore(criado, pai.firstChild);
	else pai.appendChild(criado);
	return criado;
}

/**
 * Define um atributo `w:`.
 *
 * @param alvo - Elemento.
 * @param nome - Nome local do atributo.
 * @param valor - Valor.
 */
function atributo(alvo: Element, nome: string, valor: string) {
	alvo.setAttributeNS(NAMESPACE_WORD, `w:${nome}`, valor);
}

/**
 * Põe o parágrafo inteiro em negrito.
 *
 * @param paragrafo - Paragraph element.
 */
function negrito(paragrafo: Element) {
	for (const marca of ["b", "bCs"])
		atributo(elemento(elemento(elemento(paragrafo, "pPr"), "rPr"), marca), "val", "1");
	for (const run of filhos(paragrafo, "r"))
		for (const marca of ["b", "bCs"]) atributo(elemento(elemento(run, "rPr"), marca), "val", "1");
}

/**
 * Rótulos em texto normal; só os valores depois dos dois-pontos em negrito.
 *
 * @param paragrafo - Paragraph element.
 */
function dadosEmNegrito(paragrafo: Element) {
	const conteudo = textoDe(paragrafo);
	const [modeloRun] = filhos(paragrafo, "r");
	for (const run of filhos(paragrafo, "r")) paragrafo.removeChild(run);
	for (const marca of ["b", "bCs"])
		atributo(elemento(elemento(elemento(paragrafo, "pPr"), "rPr"), marca), "val", "0");
	const acrescentar = (trecho: string, emNegrito: boolean) => {
		if (!trecho) return;
		const run =
			modeloRun ?
				clonarElemento(modeloRun)
			:	paragrafo.ownerDocument.createElementNS(NAMESPACE_WORD, "w:r");
		for (const filho of Array.from(run.childNodes))
			if (filho.nodeName !== "w:rPr") run.removeChild(filho);
		for (const marca of ["b", "bCs"])
			atributo(elemento(elemento(run, "rPr"), marca), "val", emNegrito ? "1" : "0");
		const noTexto = paragrafo.ownerDocument.createElementNS(NAMESPACE_WORD, "w:t");
		noTexto.setAttribute("xml:space", "preserve");
		noTexto.appendChild(paragrafo.ownerDocument.createTextNode(trecho));
		run.appendChild(noTexto);
		paragrafo.appendChild(run);
	};
	let cursor = 0;
	for (const rotulo of conteudo.matchAll(/(^[^:]+:\s*|;\s*(?:Cônjuge|CPF|CNPJ):\s*)/g)) {
		acrescentar(conteudo.slice(cursor, rotulo.index), true);
		acrescentar(rotulo[0], false);
		cursor = rotulo.index + rotulo[0].length;
	}
	acrescentar(conteudo.slice(cursor), true);
}

/**
 * Local e data alinhados à direita, em negrito.
 *
 * @param paragrafo - Paragraph element.
 */
function formatarData(paragrafo: Element) {
	atributo(elemento(elemento(paragrafo, "pPr"), "jc"), "val", "right");
	negrito(paragrafo);
}

/**
 * Insere linhas antes da âncora, uma por parágrafo copiado do modelo, mantidas juntas.
 *
 * @param corpo - Document body.
 * @param ancora - Paragraph the lines go before.
 * @param modeloParagrafo - Paragraph to copy.
 * @param linhas - Lines.
 * @param opcoes - Layout.
 * @param opcoes.espacoAntes - Space before the first line (a block after another).
 * @param opcoes.negrito - Values in bold even without a label.
 */
function inserirBloco(
	corpo: Element,
	ancora: Element,
	modeloParagrafo: Element,
	linhas: string[],
	opcoes: { espacoAntes?: boolean; negrito?: boolean } = {},
) {
	for (const [posicao, linha] of linhas.entries()) {
		const novo = clonarElemento(modeloParagrafo);
		substituirTexto(novo, linha);
		const propriedades = elemento(novo, "pPr"),
			espaco = elemento(propriedades, "spacing");
		atributo(espaco, "before", opcoes.espacoAntes && posicao === 0 ? "240" : "0");
		atributo(espaco, "after", "0");
		atributo(elemento(propriedades, "keepNext"), "val", posicao < linhas.length - 1 ? "1" : "0");
		if (opcoes.negrito || linha.includes(":")) dadosEmNegrito(novo);
		corpo.insertBefore(novo, ancora);
	}
}

/** Uma pessoa num bloco de assinatura. */
interface Assinatura {
	nome: string;
	documento: string;
}

/**
 * Blocos de assinatura com as células, fontes e espaços do contrato de locação: proprietários
 * (com o cônjuge ao lado) e as duas testemunhas.
 *
 * @param documentoXml - Main document.
 * @param data - Paragraph of place and date; everything after it is replaced.
 * @param proprietarios - Pairs of owner and spouse.
 * @param testemunhas - Witnesses.
 */
async function assinaturasLocacao(
	documentoXml: Document,
	data: Element,
	proprietarios: Assinatura[][],
	testemunhas: Assinatura[],
) {
	const zip = await JSZip.loadAsync(
		await readFile(path.resolve(import.meta.dirname, "../../modelos/contratos/fiador.docx")),
	);
	const arquivoLocacao = zip.file("word/document.xml");
	if (!arquivoLocacao) throw new Error("Modelo de locação sem word/document.xml.");
	const locacao = new DOMParser().parseFromString(await arquivoLocacao.async("string"), "text/xml");
	const [modeloTabela] = Array.from(locacao.getElementsByTagNameNS(NAMESPACE_WORD, "tbl"));
	const corpo = data.parentNode;
	if (!modeloTabela || !corpo) throw new Error("Modelo sem tabela de assinaturas.");
	for (let atual = data.nextSibling; atual;) {
		const seguinte = atual.nextSibling;
		if (atual.nodeName !== "w:sectPr") corpo.removeChild(atual);
		atual = seguinte;
	}
	let anterior: Node = data;
	const inserir = (novo: Node) => {
		corpo.insertBefore(novo, anterior.nextSibling);
		anterior = novo;
	};
	const grupos: (Assinatura[] | null)[] = [
		null,
		...proprietarios,
		[0, 1].map((posicao) => testemunhas[posicao] ?? { nome: "(Testemunha)", documento: "CPF:" }),
	];
	for (const [posicaoGrupo, par] of grupos.entries()) {
		const ultimo = posicaoGrupo === grupos.length - 1;
		if (ultimo) {
			const rotulo = documentoXml.createElementNS(NAMESPACE_WORD, "w:p");
			substituirTexto(rotulo, "Testemunhas:");
			negrito(rotulo);
			atributo(elemento(elemento(rotulo, "pPr"), "keepNext"), "val", "1");
			const espaco = elemento(elemento(rotulo, "pPr"), "spacing");
			atributo(espaco, "before", "240");
			atributo(espaco, "after", "240");
			for (const run of filhos(rotulo, "r")) {
				atributo(elemento(elemento(run, "rPr"), "sz"), "val", "26");
				for (const fonte of ["ascii", "hAnsi", "eastAsia", "cs"])
					atributo(elemento(elemento(run, "rPr"), "rFonts"), fonte, "Arial Narrow");
			}
			inserir(rotulo);
		}
		const tabela = documentoXml.importNode(modeloTabela, true);
		const linhas = filhos(tabela, "tr");
		for (const linha of par ? linhas.slice(0, -2) : linhas.slice(2)) tabela.removeChild(linha);
		const [regua, nomes] = filhos(tabela, "tr");
		if (!regua || !nomes) throw new Error("Tabela de assinaturas incompleta.");
		for (const [lado, coluna] of [0, 2].entries()) {
			const celula = filhos(nomes, "tc")[coluna];
			const celulaRegua = filhos(regua, "tc")[coluna];
			if (!celula || !celulaRegua) continue;
			if (par) {
				const pessoa = par[lado];
				for (const [linha, paragrafoCelula] of filhos(celula, "p").entries())
					substituirTexto(
						paragrafoCelula,
						linha === 0 ? (pessoa?.nome ?? "")
						: linha === 1 ? (pessoa?.documento ?? "")
						: "",
					);
			}
			const temNome = textoDe(celula).trim() !== "";
			for (const paragrafoRegua of Array.from(
				celulaRegua.getElementsByTagNameNS(NAMESPACE_WORD, "p"),
			)) {
				for (const desenho of Array.from(
					paragrafoRegua.getElementsByTagNameNS(NAMESPACE_WORD, "pict"),
				))
					desenho.parentNode?.removeChild(desenho);
				if (!temNome) continue;
				const propriedades = elemento(paragrafoRegua, "pPr"),
					borda = elemento(elemento(propriedades, "pBdr"), "bottom");
				for (const [nome, valor] of Object.entries({
					val: "single",
					sz: "12",
					color: "A0A0A0",
				}))
					atributo(borda, nome, valor);
				atributo(elemento(propriedades, "spacing"), "before", posicaoGrupo === 0 ? "960" : "240");
			}
		}
		for (const paragrafoTabela of Array.from(tabela.getElementsByTagNameNS(NAMESPACE_WORD, "p"))) {
			const espaco = elemento(elemento(paragrafoTabela, "pPr"), "spacing");
			atributo(espaco, "line", "276");
			atributo(espaco, "lineRule", "auto");
			const estilos = [
				elemento(elemento(paragrafoTabela, "pPr"), "rPr"),
				...filhos(paragrafoTabela, "r").map((run) => elemento(run, "rPr")),
			];
			for (const estilo of estilos)
				for (const fonte of ["ascii", "hAnsi", "eastAsia", "cs"])
					atributo(elemento(estilo, "rFonts"), fonte, ultimo ? "Times New Roman" : "Arial Narrow");
			if (textoDe(paragrafoTabela).startsWith("CPF:")) negrito(paragrafoTabela);
		}
		// Parágrafos vazios a mais saem; cada célula fica com um.
		for (const celula of Array.from(tabela.getElementsByTagNameNS(NAMESPACE_WORD, "tc")))
			for (const vazio of filhos(celula, "p").slice(1))
				if (!textoDe(vazio).trim() && !vazio.getElementsByTagNameNS(NAMESPACE_WORD, "pBdr").length)
					celula.removeChild(vazio);
		inserir(tabela);
	}
}
