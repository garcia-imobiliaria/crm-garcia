import { somarMeses } from "./contrato";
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

/** Whole remaining calendar months, rounded up for a partial month. */
export function mesesRestantes(fim: string, hoje: string): number {
	if (!fim || fim <= hoje) return 0;
	const n =
		(Number(fim.slice(0, 4)) - Number(hoje.slice(0, 4))) * 12 +
		Number(fim.slice(5, 7)) -
		Number(hoje.slice(5, 7));
	return Math.max(0, n + (fim.slice(8) > hoje.slice(8) ? 1 : 0));
}

/** Expected monthly dues, not a ledger of payments received. */
export function resumoMensal(contratos: readonly Previsao[], mes: string) {
	let aluguel = 0,
		administracao = 0,
		proprio = 0,
		quantidade = 0;
	for (const c of contratos) {
		if (!previstoNoMes(c, mes)) continue;
		const centavos = Math.round(Number(c.valor) * 100);
		if (!Number.isFinite(centavos)) continue;
		if (c.proprio) proprio += centavos;
		else {
			aluguel += centavos;
			administracao += Math.round(valorAdministracao(c) * 100);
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

/** Whether a scheduled instalment falls within the contract's term in the selected month. */
export function previstoNoMes(c: Previsao, mes: string) {
	if (!/^\d{4}-\d{2}$/.test(mes) || c.modalidade === "venda" || !c.inicio) return false;
	const primeira = c.gestao?.vencimento || somarMeses(c.inicio, 1);
	if (mes < primeira.slice(0, 7)) return false;
	const offset =
		(Number(mes.slice(0, 4)) - Number(primeira.slice(0, 4))) * 12 +
		Number(mes.slice(5)) -
		Number(primeira.slice(5, 7));
	const dia = c.gestao?.dia_pagamento
		? pagamentoNoMes(c.gestao.dia_pagamento, mes)
		: somarMeses(primeira, offset);
	const fim = c.gestao?.encerramento || (!c.gestao?.indeterminado ? c.fim : "");
	return !fim || dia <= fim;
}

/** Calendar days remaining, without local timezone or daylight-saving offsets. */
export function diasRestantes(fim: string, hoje: string): number | null {
	const diferenca = Date.parse(fim) - Date.parse(hoje);
	return Number.isFinite(diferenca) ? Math.max(0, Math.ceil(diferenca / 86400000)) : null;
}

/** Payment date in the requested month, clamped to its last valid calendar day. */
export function pagamentoNoMes(dia: number, mes: string): string {
	if (!Number.isInteger(dia) || dia < 1 || dia > 31 || !/^\d{4}-(0[1-9]|1[0-2])$/.test(mes))
		return "";
	const ultimo = new Date(Date.UTC(Number(mes.slice(0, 4)), Number(mes.slice(5)), 0)).getUTCDate();
	return `${mes}-${String(Math.min(dia, ultimo)).padStart(2, "0")}`;
}

/** Administration amount in reais; negotiated amounts take precedence over the reference rate. */
export function valorAdministracao(c: Previsao): number {
	if (c.proprio) return 0;
	const g = c.gestao;
	const valor =
		g?.administracao_valor !== undefined
			? Number(g.administracao_valor)
			: (Number(c.valor) * Number(g?.administracao_percentual ?? 0)) / 100;
	return Number.isFinite(valor) && valor >= 0 ? Math.round(valor * 100) / 100 : 0;
}
