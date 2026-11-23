// Leitura dos arquivos do Office gerados nos testes: falham com mensagem quando a parte ou o
// trecho procurado não existe.
import type JSZip from "jszip";

/**
 * Conteúdo de uma parte do pacote (`word/document.xml`, `xl/styles.xml`, ...).
 *
 * @param zip - Pacote aberto.
 * @param nome - Caminho da parte.
 *
 * @returns O texto da parte.
 */
export async function lerParte(zip: JSZip, nome: string): Promise<string> {
	const parte = zip.file(nome);
	if (!parte) throw new Error(`Parte ${nome} ausente.`);
	return parte.async("string");
}

/**
 * Primeira ocorrência da expressão no texto.
 *
 * @param expressao - Expressão procurada.
 * @param texto - Texto.
 *
 * @returns A ocorrência, com os grupos.
 */
export function casar(expressao: RegExp, texto: string): RegExpExecArray {
	const ocorrencia = expressao.exec(texto);
	if (!ocorrencia) throw new Error(`${String(expressao)} não encontrado.`);
	return ocorrencia;
}

/**
 * Trecho do texto entre dois marcadores.
 *
 * @param texto - Texto.
 * @param inicio - Marcador antes do trecho.
 * @param fim - Marcador depois do trecho.
 *
 * @returns O trecho.
 */
export function entre(texto: string, inicio: string, fim: string): string {
	const [, depois] = texto.split(inicio);
	const [trecho] = (depois ?? "").split(fim);
	if (depois === undefined || trecho === undefined) throw new Error(`${inicio} ausente.`);
	return trecho;
}
