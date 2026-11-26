// Documentos anexados aos contratos: nome seguro dos downloads e conferência dos anexos.
import JSZip from "jszip";

import { AGREEMENT_DOCUMENT_MAX_BYTES } from "@crm/shared";

const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

/**
 * Nome do arquivo baixado a partir do título do contrato.
 *
 * @param titulo - Título do contrato.
 * @param extensao - `pdf` ou `docx`.
 *
 * @returns Nome sem caracteres proibidos em sistemas de arquivos, com a extensão uma vez só.
 */
export function nomeArquivo(titulo: string, extensao: "pdf" | "docx"): string {
	const nome =
		titulo
			.normalize("NFC")
			.replaceAll(/[<>:"/\\|?*\p{Cc}]/gu, " ")
			.replaceAll(/\s+/g, " ")
			.trim()
			.replace(/\.(pdf|docx)$/i, "")
			.replace(/[. ]+$/, "")
			.slice(0, 150)
			.trim() || "Contrato";
	return `${nome}.${extensao}`;
}

/**
 * Se o anexo é um PDF ou um Word aceitável: PDF pelo cabeçalho; Word como pacote OOXML com o
 * documento principal, sem macros, objetos incorporados, caminhos com `..` ou tamanho excessivo
 * descompactado.
 *
 * @param conteudo - Bytes recebidos.
 * @param mime - Tipo declarado.
 *
 * @returns Verdadeiro quando o arquivo pode ser guardado.
 */
export async function documentoValido(conteudo: Buffer, mime: string): Promise<boolean> {
	if (!conteudo.length || conteudo.length > AGREEMENT_DOCUMENT_MAX_BYTES) return false;
	if (mime === "application/pdf") return conteudo.subarray(0, 5).toString() === "%PDF-";
	if (mime !== DOCX) return false;
	let zip: JSZip;
	try {
		zip = await JSZip.loadAsync(conteudo);
	} catch {
		return false;
	}
	const nomes = Object.keys(zip.files);
	if (
		nomes.length > 1000 ||
		!nomes.includes("word/document.xml") ||
		nomes.some((nome) => nome.includes("..") || /vbaProject|embeddings\//i.test(nome))
	)
		return false;
	const tipos = zip.file("[Content_Types].xml");
	if (!tipos) return false;
	const xml = await tipos.async("string");
	if (xml.length > 200_000) return false;
	return xml.includes("wordprocessingml.document.main+xml") && !/macroEnabled/i.test(xml);
}
