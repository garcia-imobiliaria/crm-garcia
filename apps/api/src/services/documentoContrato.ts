// Documentos de uma versão de contrato gerado: Word preenchido e PDF convertido dele.
import { pdfDeWord } from "./conversaoPdf";
import { gerarLocacao } from "./minutaLocacao";
import { gerarVenda } from "./minutaVenda";
import { renderizar } from "./preenchimentoDocx";

import type { LeaseData, SaleData } from "@crm/shared";

/**
 * Word de uma versão gerada (locação ou venda de herdeiros).
 *
 * @param d - Dados da versão, sem pendências.
 *
 * @returns O documento Word.
 */
export function word(d: LeaseData | SaleData): Promise<Buffer> {
	return d.modalidade === "venda" ?
			renderizar(gerarVenda(d), "venda")
		:	renderizar(gerarLocacao(d), d.garantia === "seguro" ? "seguro" : "fiador");
}

/**
 * PDF de uma versão gerada, convertido do Word.
 *
 * @param d - Dados da versão, sem pendências.
 *
 * @returns O PDF.
 */
export async function pdf(d: LeaseData | SaleData): Promise<Buffer> {
	return pdfDeWord(await word(d));
}
