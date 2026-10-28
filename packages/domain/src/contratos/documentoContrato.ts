// Documentos de uma versão de contrato gerado: Word preenchido e PDF convertido dele.
import { pdfDeWord } from "./conversaoPdf";
import { gerarLocacao } from "./minutaLocacao";
import { gerarVenda } from "./minutaVenda";
import { renderizar } from "./preenchimentoDocx";

import type { LeaseData, SaleData } from "@crm/shared";

/**
 * Word de uma versão gerada (locação ou venda de herdeiros).
 *
 * @param dados - Dados da versão, sem pendências.
 *
 * @returns O documento Word.
 */
export function word(dados: LeaseData | SaleData): Promise<Buffer> {
	return dados.modalidade === "venda" ?
			renderizar(gerarVenda(dados), "venda")
		:	renderizar(gerarLocacao(dados), dados.garantia === "seguro" ? "seguro" : "fiador");
}

/**
 * PDF de uma versão gerada, convertido do Word.
 *
 * @param dados - Dados da versão, sem pendências.
 *
 * @returns O PDF.
 */
export async function pdf(dados: LeaseData | SaleData): Promise<Buffer> {
	return pdfDeWord(await word(dados));
}
