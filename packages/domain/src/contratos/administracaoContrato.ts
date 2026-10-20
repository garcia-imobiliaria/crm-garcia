import { readFile } from "node:fs/promises";
import path from "node:path";

import { DOMParser, XMLSerializer } from "@xmldom/xmldom";
import JSZip from "jszip";

import { AGREEMENT_SIGNING_CITY } from "@crm/shared";

import { data, dinheiro } from "./extensoContrato";
import { concordancia } from "./participantesContrato";
import { documento } from "./qualificacaoContrato";
import { ErroContrato } from "./validacaoContrato";

import type {
	AdministrationData,
	AgreementData,
	AgreementParty,
	ContactRecord,
	ExternalData,
	LeaseData,
} from "@crm/shared";

import type { Executor } from "../comum/tipos";

const NAMESPACE_WORD = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";

/** Reads a contact with the columns that the administration snapshot uses. */
const SELECIONAR_CONTATO =
	"SELECT id,nome,tipo_pessoa,sexo,cpf,cnpj,rg,orgao_expedidor,nacionalidade,estado_civil,profissao,telefone,email,endereco,dados_bancarios FROM contatos WHERE id=$1";

/** Contact as the administration snapshot reads it. */
type ContatoQualificado = Pick<
	ContactRecord,
	| "id"
	| "nome"
	| "tipo_pessoa"
	| "sexo"
	| "cpf"
	| "cnpj"
	| "rg"
	| "orgao_expedidor"
	| "nacionalidade"
	| "estado_civil"
	| "profissao"
	| "telefone"
	| "email"
	| "endereco"
	| "dados_bancarios"
>;

/**
 * Captures registry data once, within the transaction that saves a rental version.
 *
 * @param db - Executor of the saving transaction.
 * @param dados - Validated agreement data.
 *
 * @returns The snapshot, or `null` when the agreement has no administration.
 */
export async function capturarAdministracao(
	db: Executor,
	dados: AgreementData,
): Promise<AdministrationData | null> {
	if (dados.modalidade !== "locacao" || !dados.com_administracao) return null;
	if (!dados.externo)
		return {
			locadores: await capturarLocadoresDoContrato(db, dados.locadores),
			aluguel: dados.aluguel,
			endereco_imovel: dados.endereco_imovel,
			uso: dados.uso,
			assinatura: dados.assinatura,
			cidade_assinatura: dados.cidade_assinatura,
			testemunhas: dados.testemunhas,
		};
	const imovel = (
		await db.query<{
			endereco: string;
			bairro: string;
			cidade: string;
			estado: string;
			cep: string;
		}>(
			"SELECT concat_ws(', ',logradouro,numero,complemento) endereco,bairro,cidade,estado,cep FROM imoveis WHERE id=$1",
			[dados.imovel_id],
		)
	).rows[0];
	return {
		locadores: await capturarLocadoresDoCadastro(db, dados.locadores),
		aluguel: dados.aluguel,
		endereco_imovel: [imovel?.endereco, imovel?.bairro, imovel?.cidade, imovel?.estado, imovel?.cep]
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
 * @param db - Executor of the saving transaction.
 * @param contatoId - Contact id of the party.
 *
 * @returns The contact.
 */
async function buscarContato(db: Executor, contatoId: string | null): Promise<ContatoQualificado> {
	const contato = (await db.query<ContatoQualificado>(SELECIONAR_CONTATO, [contatoId])).rows[0];
	if (!contato) throw new ErroContrato("Proprietário não encontrado.", 404);
	return contato;
}

/**
 * Generated rental: the owners keep the qualification typed in the agreement; only the bank
 * details come from the registry.
 *
 * @param db - Executor of the saving transaction.
 * @param locadores - Owners of the agreement.
 *
 * @returns The owners of the snapshot.
 */
async function capturarLocadoresDoContrato(
	db: Executor,
	locadores: LeaseData["locadores"],
): Promise<AdministrationData["locadores"]> {
	const capturados: AdministrationData["locadores"] = [];
	for (const locador of locadores) {
		const contato = await buscarContato(db, locador.contato_id);
		capturados.push({ pessoa: { ...locador }, banco: { ...contato.dados_bancarios } });
	}
	return capturados;
}

/**
 * External rental: the owners and their linked spouses are qualified from the registry.
 *
 * @param db - Executor of the saving transaction.
 * @param locadores - Owners of the agreement.
 *
 * @returns The owners of the snapshot.
 */
async function capturarLocadoresDoCadastro(
	db: Executor,
	locadores: ExternalData["locadores"],
): Promise<AdministrationData["locadores"]> {
	const capturados: AdministrationData["locadores"] = [];
	for (const locador of locadores) {
		const contato = await buscarContato(db, locador.contato_id);
		const pessoa = pessoaDoContato(contato);
		const vinculo = (
			await db.query<{ parceiro_id: string }>(
				"SELECT parceiro_id FROM contato_conjuges WHERE contato_id=$1",
				[contato.id],
			)
		).rows[0];
		if (vinculo) {
			const conjuge = (
				await db.query<ContatoQualificado>(SELECIONAR_CONTATO, [vinculo.parceiro_id])
			).rows[0];
			if (conjuge) pessoa.conjuge = pessoaDoContato(conjuge);
		}
		capturados.push({ pessoa, banco: { ...contato.dados_bancarios } });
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
		tipo_pessoa: contato.tipo_pessoa,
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

/**
 * Generates the administration document from the untouched agency model.
 *
 * @param administracao - Administration snapshot of the agreement version.
 *
 * @returns The filled DOCX.
 */
export async function wordAdministracao(administracao: AdministrationData): Promise<Buffer> {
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
		if (!pessoa.nome || !pessoa.tratamento || !(pessoa.cpf || pessoa.cnpj))
			throw new ErroContrato("Complete nome, sexo e CPF/CNPJ dos proprietários no contato.", 422);
		if (
			!banco.banco ||
			!banco.agencia ||
			!banco.conta ||
			!banco.tipo ||
			!banco.titular ||
			!banco.documento
		)
			throw new ErroContrato(
				`Complete os dados bancários de repasse de ${pessoa.nome} no contato e salve novamente o contrato.`,
				422,
			);
	}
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
	const textoOriginal = (numero: number) =>
		Array.from(paragrafo(numero).getElementsByTagNameNS(NAMESPACE_WORD, "t"))
			.map((noTexto) => noTexto.textContent ?? "")
			.join("");
	const substituir = (numero: number, conteudo: string) => {
		substituirTexto(paragrafo(numero), conteudo);
	};

	/**
	 * Fills a block of consecutive model paragraphs once per owner: the first owner uses the
	 * model's paragraphs, the next ones get copies inserted before the anchor.
	 *
	 * @param primeiro - Number of the first paragraph of the block.
	 * @param ultimo - Number of the last paragraph of the block; copies go right after it.
	 * @param linhasPorLocador - Lines of the block for each owner.
	 */
	const repetirBloco = (primeiro: number, ultimo: number, linhasPorLocador: string[][]) => {
		const ancora = paragrafo(ultimo).nextSibling;
		for (const [posicaoLocador, linhas] of linhasPorLocador.entries())
			for (const [deslocamento, linha] of linhas.entries()) {
				const modelo = paragrafo(primeiro + deslocamento);
				const destino = posicaoLocador === 0 ? modelo : clonarElemento(modelo);
				substituirTexto(destino, linha);
				if (posicaoLocador > 0) corpo.insertBefore(destino, ancora);
			}
	};

	const papel = concordancia(
		"locador",
		administracao.locadores.map((locador) => locador.pessoa),
	);
	substituir(14, `II – ${papel.termo.toUpperCase()}:`);
	// Each owner receives the same original qualification block, in the same paragraph style.
	repetirBloco(
		16,
		18,
		administracao.locadores.map(({ pessoa }) => [
			`Nome: ${pessoa.nome}${pessoa.conjuge ? `; Cônjuge: ${pessoa.conjuge.nome}` : ""}`,
			`Nacionalidade: ${pessoa.nacionalidade}${pessoa.conjuge ? `; ${pessoa.conjuge.nacionalidade}` : ""}`,
			`${documento(pessoa)}${pessoa.conjuge ? `; ${documento(pessoa.conjuge)}` : ""}`,
		]),
	);
	substituir(22, administracao.endereco_imovel);
	substituir(26, `ALUGUEL: ${dinheiro(administracao.aluguel)}.`);
	repetirBloco(
		29,
		33,
		administracao.locadores.map(({ banco }) => [
			`Agência: ${banco.agencia ?? ""}`,
			`Conta ${banco.tipo ?? ""}: ${banco.conta ?? ""}`,
			banco.banco ?? "",
			banco.titular ?? "",
			`CPF/CNPJ: ${banco.documento ?? ""}`,
		]),
	);
	substituir(36, `Uso ou Finalidade: ${administracao.uso || "Conforme contrato de locação"}`);
	substituir(
		49,
		textoOriginal(49).replace(/R\$\s*xx\s*\(xx por extenso\)/i, dinheiro(administracao.aluguel)),
	);
	substituir(75, `${administracao.cidade_assinatura}, ${data(administracao.assinatura)}.`);

	const [assinaturas, testemunhas] = filhos(corpo, "tbl");
	if (!assinaturas || !testemunhas)
		throw new Error("Modelo de administração sem as tabelas de assinatura.");
	const modeloAssinatura = clonarElemento(assinaturas);

	/**
	 * Writes one line per paragraph of a table cell, copying the first paragraph when the cell
	 * needs more lines; extra paragraphs are emptied.
	 *
	 * @param tabela - Signature or witness table.
	 * @param posicaoCelula - Cell position among the table's cells.
	 * @param linhas - Lines to write.
	 */
	const preencherCelula = (tabela: Element, posicaoCelula: number, linhas: string[]) => {
		const celula = Array.from(tabela.getElementsByTagNameNS(NAMESPACE_WORD, "tc"))[posicaoCelula];
		if (!celula) throw new Error(`Tabela de assinatura sem a célula ${String(posicaoCelula)}.`);
		const existentes = filhos(celula, "p");
		const [primeiro] = existentes;
		if (!primeiro) throw new Error("Célula de assinatura sem parágrafo.");
		const acrescentados = linhas.slice(existentes.length).map(() => {
			const novo = clonarElemento(primeiro);
			celula.appendChild(novo);
			return novo;
		});
		for (const [posicao, destino] of [...existentes, ...acrescentados].entries())
			substituirTexto(destino, linhas[posicao] ?? "");
	};
	preencherCelula(assinaturas, 5, []);
	let anterior: Node = assinaturas;
	for (const { pessoa } of administracao.locadores) {
		const bloco = clonarElemento(modeloAssinatura);
		preencherCelula(bloco, 3, [
			`${pessoa.nome} (${concordancia("locador", [pessoa]).termo})`,
			documento(pessoa),
		]);
		preencherCelula(
			bloco,
			5,
			pessoa.conjuge ? [`${pessoa.conjuge.nome} (Cônjuge)`, documento(pessoa.conjuge)] : [],
		);
		const separador = documentoXml.createElementNS(NAMESPACE_WORD, "w:p");
		corpo.insertBefore(separador, anterior.nextSibling);
		corpo.insertBefore(bloco, separador.nextSibling);
		anterior = bloco;
	}
	for (const [posicao, celula] of [3, 5].entries()) {
		const testemunha = administracao.testemunhas[posicao];
		preencherCelula(testemunhas, celula, [
			testemunha?.nome || "Nome: ________________________",
			testemunha?.cpf ? `CPF: ${testemunha.cpf}` : "CPF: ________________________",
		]);
	}
	zip.file("word/document.xml", new XMLSerializer().serializeToString(documentoXml));
	return zip.generateAsync({ type: "nodebuffer" });
}
