import { readFile } from "node:fs/promises";

import { ErroDominio } from "../comum/erros";
import { pdfDeWord } from "../contratos/conversaoPdf";

import type { Documento } from "../contratos/servico";

const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

/** Documentos base de cadastro: a modalidade em que cabem, o modelo aprovado e o nome do download. */
const MODELOS = new Map([
	[
		"autorizacao_venda",
		{
			modalidade: "venda",
			arquivo: new URL("../../modelos/cadastro/autorizacao-venda.docx", import.meta.url),
			nome: "Autorização de venda",
		},
	],
	[
		"ficha_locacao",
		{
			modalidade: "locacao",
			arquivo: new URL("../../modelos/cadastro/ficha-locacao.docx", import.meta.url),
			nome: "Ficha de cadastro de locação",
		},
	],
]);

/**
 * Diz se o tipo da rota `modelo-base` é um documento base de cadastro.
 *
 * @param tipo - Valor recebido na consulta.
 *
 * @returns Verdadeiro para `autorizacao_venda` e `ficha_locacao`.
 */
export function ehDocumentoBaseCadastro(tipo: unknown): boolean {
	return typeof tipo === "string" && MODELOS.has(tipo);
}

/**
 * Entrega o documento base aprovado, sem reescrever texto nem formatação. A ficha de locação
 * serve a locatário e fiador: quem preenche marca o papel.
 *
 * @param tipo - Documento pedido, de uma lista fechada.
 * @param modalidade - Modalidade da tela, para não cruzar documentos.
 * @param formato - `docx` (Word editável, o padrão) ou `pdf`.
 *
 * @returns O documento.
 */
export async function documentoBaseCadastro(
	tipo: unknown,
	modalidade: unknown,
	formato: unknown = "docx",
): Promise<Documento> {
	const modelo = typeof tipo === "string" ? MODELOS.get(tipo) : undefined;
	if (!modelo) throw new ErroDominio("Documento base indisponível.");
	if (modalidade !== modelo.modalidade)
		throw new ErroDominio("Documento incompatível com a modalidade.");
	if (formato !== "docx" && formato !== "pdf")
		throw new ErroDominio("Formato inválido. Escolha Word ou PDF.");
	const word = await readFile(modelo.arquivo);
	return formato === "pdf" ?
			{ conteudo: await pdfDeWord(word), mime: "application/pdf", nome: `${modelo.nome}.pdf` }
		:	{ conteudo: word, mime: DOCX, nome: `${modelo.nome}.docx` };
}
