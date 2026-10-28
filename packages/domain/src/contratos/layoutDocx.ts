// Ajustes de layout comuns aos Word gerados: cabeçalho com logotipo e blocos de assinatura.
import { DOMParser, XMLSerializer } from "@xmldom/xmldom";

import type JSZip from "jszip";

const NAMESPACE_WORD = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";

/**
 * Primeiro filho com o nome dado, criado ao final quando não existe.
 *
 * @param elemento - Elemento pai.
 * @param nome - Nome local, sem o prefixo `w:`.
 *
 * @returns O filho.
 */
function filho(elemento: Element, nome: string): Element {
	const existente = Array.from(elemento.childNodes).find(
		(nodo): nodo is Element =>
			nodo.nodeType === 1 &&
			(nodo as Element).localName === nome &&
			(nodo as Element).namespaceURI === NAMESPACE_WORD,
	);
	if (existente) return existente;
	const criado = elemento.ownerDocument.createElementNS(NAMESPACE_WORD, `w:${nome}`);
	elemento.appendChild(criado);
	return criado;
}

/**
 * Define um atributo `w:` do elemento.
 *
 * @param elemento - Elemento.
 * @param nome - Nome local do atributo.
 * @param valor - Valor.
 */
function definir(elemento: Element, nome: string, valor: string) {
	elemento.setAttributeNS(NAMESPACE_WORD, `w:${nome}`, valor);
}

/**
 * Altura de linha normal mantém o logotipo inteiro no LibreOffice, com margem de cabeçalho zero.
 *
 * @param zip - Pacote do documento.
 * @param documento - DOM do documento principal.
 */
export async function ajustarCabecalhos(zip: JSZip, documento: Document) {
	for (const margens of Array.from(documento.getElementsByTagNameNS(NAMESPACE_WORD, "pgMar"))) {
		definir(margens, "header", "0");
		definir(
			margens,
			"top",
			String(Math.max(1700, Number(margens.getAttributeNS(NAMESPACE_WORD, "top")))),
		);
	}
	const cabecalhos = Object.keys(zip.files).filter((nome) => /^word\/header\d+\.xml$/.test(nome));
	for (const nome of cabecalhos) {
		const arquivo = zip.file(nome);
		if (!arquivo) continue;
		const cabecalho = new DOMParser().parseFromString(await arquivo.async("string"), "text/xml");
		for (const paragrafo of Array.from(cabecalho.getElementsByTagNameNS(NAMESPACE_WORD, "p"))) {
			const propriedades = filho(paragrafo, "pPr"),
				espaco = filho(propriedades, "spacing");
			definir(filho(propriedades, "jc"), "val", "center");
			for (const [atributo, valor] of Object.entries({
				line: "240",
				lineRule: "auto",
				before: "120",
				after: "120",
			}))
				definir(espaco, atributo, valor);
			for (const run of Array.from(paragrafo.getElementsByTagNameNS(NAMESPACE_WORD, "r"))) {
				const formato = filho(run, "rPr");
				for (const posicao of Array.from(
					formato.getElementsByTagNameNS(NAMESPACE_WORD, "position"),
				))
					formato.removeChild(posicao);
				definir(filho(formato, "vertAlign"), "val", "baseline");
			}
		}
		zip.file(nome, new XMLSerializer().serializeToString(cabecalho));
	}
}

/**
 * Mantém cada linha de assinatura e a identificação dela na mesma página.
 *
 * @param documento - DOM do documento principal.
 */
export function manterAssinaturas(documento: Document) {
	for (const tabela of Array.from(documento.getElementsByTagNameNS(NAMESPACE_WORD, "tbl"))) {
		const linhas = Array.from(tabela.getElementsByTagNameNS(NAMESPACE_WORD, "tr"));
		for (const [posicao, linha] of linhas.entries()) {
			definir(filho(filho(linha, "trPr"), "cantSplit"), "val", "1");
			for (const paragrafo of Array.from(linha.getElementsByTagNameNS(NAMESPACE_WORD, "p"))) {
				const propriedades = filho(paragrafo, "pPr");
				definir(filho(propriedades, "keepLines"), "val", "1");
				definir(filho(propriedades, "keepNext"), "val", posicao < linhas.length - 1 ? "1" : "0");
			}
		}
	}
}
