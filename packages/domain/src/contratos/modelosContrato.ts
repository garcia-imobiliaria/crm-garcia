// Modelos originais de contrato enviados pela imobiliária: o texto de cada parágrafo (para montar
// as substituições) e o arquivo Word que é preenchido. Os índices são as posições dos parágrafos
// diretamente no corpo do documento (`w:body/w:p`).
import fiador from "../../modelos/contratos/fiador.json";
import herdeiros from "../../modelos/contratos/herdeiros.json";
import loft from "../../modelos/contratos/loft.json";

/** Parágrafo de um modelo: posição no corpo do documento e texto original. */
export interface ParagrafoModelo {
	indice: number;
	texto: string;
}

/** Arquivos Word dos modelos. Caução usa o modelo de fiador com a cláusula própria. */
export type ArquivoModelo = "fiador" | "seguro" | "venda";

// Endereços literais: é por eles que a Vercel sabe quais arquivos publicar com a API.
const ARQUIVOS: Readonly<Record<ArquivoModelo, URL>> = {
	fiador: new URL("../../modelos/contratos/fiador.docx", import.meta.url),
	seguro: new URL("../../modelos/contratos/seguro.docx", import.meta.url),
	venda: new URL("../../modelos/contratos/venda.docx", import.meta.url),
};

/**
 * Parágrafos do modelo de locação da garantia.
 *
 * @param garantia - Garantia da locação.
 *
 * @returns Os parágrafos: o modelo LOFT para seguro-fiança, o de fiador para fiança e caução.
 */
export function modeloLocacao(garantia: "fiador" | "seguro" | "caucao"): ParagrafoModelo[] {
	return garantia === "seguro" ? loft : fiador;
}

/**
 * Parágrafos do modelo de compra e venda de herdeiros.
 *
 * @returns Os parágrafos do modelo.
 */
export function modeloVenda(): ParagrafoModelo[] {
	return herdeiros;
}

/**
 * Endereço do arquivo Word de um modelo.
 *
 * @param modelo - Modelo.
 *
 * @returns O endereço (`file:`) do `.docx`.
 */
export function arquivoModelo(modelo: ArquivoModelo): URL {
	return ARQUIVOS[modelo];
}
