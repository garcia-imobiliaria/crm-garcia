import { DOMParser, XMLSerializer } from "@xmldom/xmldom";
import type JSZip from "jszip";
const W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
function filho(el: Element, nome: string) {
	let result = Array.from(el.childNodes).find(
		(n): n is Element =>
			n.nodeType === 1 && (n as Element).localName === nome && (n as Element).namespaceURI === W,
	);
	if (!result) {
		result = el.ownerDocument.createElementNS(W, `w:${nome}`);
		el.appendChild(result);
	}
	return result;
}
function definir(el: Element, nome: string, valor: string) {
	el.setAttributeNS(W, `w:${nome}`, valor);
}

/**
 * Normal line height keeps inline logos intact in LibreOffice, at zero header margin.
 *
 * @param zip - Document package.
 * @param doc - Main document DOM.
 */
export async function ajustarCabecalhos(zip: JSZip, doc: Document) {
	for (const m of Array.from(doc.getElementsByTagNameNS(W, "pgMar"))) {
		definir(m, "header", "0");
		definir(m, "top", String(Math.max(1700, Number(m.getAttributeNS(W, "top")))));
	}
	for (const nome of Object.keys(zip.files).filter((n) => /^word\/header\d+\.xml$/.test(n))) {
		const header = new DOMParser().parseFromString(
			await zip.file(nome)!.async("string"),
			"text/xml",
		);
		for (const p of Array.from(header.getElementsByTagNameNS(W, "p"))) {
			const pr = filho(p, "pPr"),
				spacing = filho(pr, "spacing");
			definir(filho(pr, "jc"), "val", "center");
			for (const [n, v] of Object.entries({
				line: "240",
				lineRule: "auto",
				before: "120",
				after: "120",
			}))
				definir(spacing, n, v);
			for (const r of Array.from(p.getElementsByTagNameNS(W, "r"))) {
				const rp = filho(r, "rPr");
				for (const pos of Array.from(rp.getElementsByTagNameNS(W, "position"))) rp.removeChild(pos);
				definir(filho(rp, "vertAlign"), "val", "baseline");
			}
		}
		zip.file(nome, new XMLSerializer().serializeToString(header));
	}
}

/**
 * Keeps each signature line and its identification on the same page.
 *
 * @param doc - Main document DOM.
 */
export function manterAssinaturas(doc: Document) {
	for (const table of Array.from(doc.getElementsByTagNameNS(W, "tbl"))) {
		const rows = Array.from(table.getElementsByTagNameNS(W, "tr"));
		for (const [i, row] of rows.entries()) {
			definir(filho(filho(row, "trPr"), "cantSplit"), "val", "1");
			for (const p of Array.from(row.getElementsByTagNameNS(W, "p"))) {
				const pp = filho(p, "pPr");
				definir(filho(pp, "keepLines"), "val", "1");
				definir(filho(pp, "keepNext"), "val", i < rows.length - 1 ? "1" : "0");
			}
		}
	}
}
