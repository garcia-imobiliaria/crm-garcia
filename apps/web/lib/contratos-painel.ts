import { somarMeses } from "./contrato";

import type { AgreementDetail, AgreementDocument } from "@crm/shared";

interface Previsao {
	inicio: string;
	fim: string;
	valor: string;
	modalidade: string;
	proprio?: boolean;
	gestao?: {
		vencimento?: string;
		dia_pagamento?: number;
		administracao_percentual?: string;
		administracao_valor?: string;
		indeterminado?: boolean;
		status?: string;
		encerramento?: string;
	};
}

/**
 * Whole remaining calendar months, rounded up for a partial month.
 *
 * @param fim - End date (`AAAA-MM-DD`).
 * @param hoje - Today (`AAAA-MM-DD`).
 *
 * @returns The number of months; 0 once ended.
 */
export function mesesRestantes(fim: string, hoje: string): number {
	if (!fim || fim <= hoje) return 0;
	const meses =
		(Number(fim.slice(0, 4)) - Number(hoje.slice(0, 4))) * 12 +
		Number(fim.slice(5, 7)) -
		Number(hoje.slice(5, 7));
	return Math.max(0, meses + (fim.slice(8) > hoje.slice(8) ? 1 : 0));
}

/**
 * Expected monthly dues, not a ledger of payments received.
 *
 * @param contratos - Contracts of the list.
 * @param mes - Month (`AAAA-MM`).
 *
 * @returns Rent, administration fee and how many contracts are due.
 */
export function resumoMensal(contratos: readonly Previsao[], mes: string) {
	let aluguel = 0,
		administracao = 0,
		proprio = 0,
		quantidade = 0;
	for (const contrato of contratos) {
		if (!previstoNoMes(contrato, mes)) continue;
		const centavos = Math.round(Number(contrato.valor) * 100);
		if (!Number.isFinite(centavos)) continue;
		if (contrato.proprio) proprio += centavos;
		else {
			aluguel += centavos;
			administracao += Math.round(valorAdministracao(contrato) * 100);
		}
		quantidade++;
	}
	return {
		aluguel: aluguel / 100,
		administracao: administracao / 100,
		proprio: proprio / 100,
		total: (administracao + proprio) / 100,
		quantidade,
	};
}

/**
 * Whether a scheduled instalment falls within the contract's term in the selected month.
 *
 * @param contrato - Contract of the list.
 * @param mes - Month (`AAAA-MM`).
 *
 * @returns `true` when an instalment is due that month.
 */
export function previstoNoMes(contrato: Previsao, mes: string) {
	if (!/^\d{4}-\d{2}$/.test(mes) || contrato.modalidade === "venda" || !contrato.inicio)
		return false;
	const primeira = contrato.gestao?.vencimento || somarMeses(contrato.inicio, 1);
	if (mes < primeira.slice(0, 7)) return false;
	const offset =
		(Number(mes.slice(0, 4)) - Number(primeira.slice(0, 4))) * 12 +
		Number(mes.slice(5)) -
		Number(primeira.slice(5, 7));
	const dia =
		contrato.gestao?.dia_pagamento ?
			pagamentoNoMes(contrato.gestao.dia_pagamento, mes)
		:	somarMeses(primeira, offset);
	const fim =
		contrato.gestao?.encerramento || (!contrato.gestao?.indeterminado ? contrato.fim : "");
	return !fim || dia <= fim;
}

/**
 * Calendar days remaining, without local timezone or daylight-saving offsets.
 *
 * @param fim - End date (`AAAA-MM-DD`).
 * @param hoje - Today (`AAAA-MM-DD`).
 *
 * @returns The days, or `null` for an invalid date.
 */
export function diasRestantes(fim: string, hoje: string): number | null {
	const diferenca = Date.parse(fim) - Date.parse(hoje);
	return Number.isFinite(diferenca) ? Math.max(0, Math.ceil(diferenca / 86400000)) : null;
}

/**
 * Payment date in the requested month, clamped to its last valid calendar day.
 *
 * @param dia - Payment day (1 to 31).
 * @param mes - Month (`AAAA-MM`).
 *
 * @returns The date (`AAAA-MM-DD`), or empty for invalid input.
 */
export function pagamentoNoMes(dia: number, mes: string): string {
	if (!Number.isInteger(dia) || dia < 1 || dia > 31 || !/^\d{4}-(0[1-9]|1[0-2])$/.test(mes))
		return "";
	const ultimo = new Date(Date.UTC(Number(mes.slice(0, 4)), Number(mes.slice(5)), 0)).getUTCDate();
	return `${mes}-${String(Math.min(dia, ultimo)).padStart(2, "0")}`;
}

/**
 * Payment date the panel shows for a rental: the one in the requested month, or the first due date
 * while that month comes before it.
 *
 * @param contrato - Contract of the list.
 * @param mes - Month (`AAAA-MM`).
 *
 * @returns The date (`AAAA-MM-DD`), or an empty string when it is not known.
 */
export function pagamentoNoPainel(contrato: Previsao, mes: string): string {
	const gravado = contrato.gestao?.vencimento || somarMeses(contrato.inicio, 1);
	const dia = contrato.gestao?.dia_pagamento ?? Number(gravado.slice(8, 10));
	const primeiro = contrato.gestao?.vencimento || pagamentoNoMes(dia, gravado.slice(0, 7));
	const doMes = pagamentoNoMes(dia, mes);
	return doMes && doMes < primeiro ? primeiro : doMes;
}

/**
 * Administration amount in reais; negotiated amounts take precedence over the reference rate.
 *
 * @param contrato - Contract being summarized.
 *
 * @returns Administration amount in reais.
 */
export function valorAdministracao(contrato: Previsao): number {
	if (contrato.proprio) return 0;
	const dadosGestao = contrato.gestao;
	const valor =
		dadosGestao?.administracao_valor !== undefined ?
			Number(dadosGestao.administracao_valor)
		:	(Number(contrato.valor) * Number(dadosGestao?.administracao_percentual ?? 0)) / 100;
	return Number.isFinite(valor) && valor >= 0 ? Math.round(valor * 100) / 100 : 0;
}

/**
 * Arquivo do contrato que ficou em uma versão anterior, quando a atual não tem nenhum. O contrato
 * externo não gera documento: o arquivo dele vale para qualquer versão.
 *
 * @param contrato - Contrato aberto, com os arquivos do mais novo ao mais antigo.
 *
 * @returns O arquivo mais recente, ou nada.
 */
export function arquivoDeOutraVersao(
	contrato: Pick<AgreementDetail, "versao" | "documentos"> & { dados: { externo?: boolean } },
): AgreementDocument | undefined {
	const recente = contrato.documentos.find((anexo) => anexo.categoria === "contrato");
	return contrato.dados.externo || recente?.versao === contrato.versao ? undefined : recente;
}
