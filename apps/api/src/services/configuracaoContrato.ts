import { LEASE_INDEXES } from "@crm/shared";

import { ErroContrato } from "./validacaoContrato";

import type { AgreementSettingsData } from "@crm/shared";

// Configuração padrão dos contratos de locação: índice, prazo, multas e cláusulas de garantia.

/**
 * Valida a configuração enviada pela gestão.
 *
 * @param b - Dados recebidos.
 *
 * @returns A configuração normalizada.
 */
export function validarConfiguracao(b: unknown): AgreementSettingsData {
	if (typeof b !== "object" || b === null) throw new ErroContrato("Configuração inválida.");
	const d: Record<string, unknown> = { ...b };
	const indice = LEASE_INDEXES.find((i) => i === d.indice_reajuste);
	if (!indice) throw new ErroContrato("Selecione o índice de reajuste.");
	const prazo = Number(d.prazo_meses);
	if (!Number.isInteger(prazo) || prazo < 1 || prazo > 120)
		throw new ErroContrato("Prazo padrão: informe entre 1 e 120 meses.");
	const percentual = (k: string) => {
		const v = typeof d[k] === "string" || typeof d[k] === "number" ? String(d[k]).trim() : "";
		if (v && !/^\d{1,3}(\.\d{1,2})?$/.test(v))
			throw new ErroContrato("Revise os valores de multa e juros.");
		return v;
	};
	const clausula = (k: string) => {
		const v = d[k];
		if (typeof v !== "string" || !v.trim() || v.length > 10000)
			throw new ErroContrato(
				"Preencha as três cláusulas de garantia (até 10.000 caracteres cada).",
			);
		return v.trim();
	};
	return {
		indice_reajuste: indice,
		prazo_meses: prazo,
		multa_atraso: percentual("multa_atraso"),
		juros_mensal: percentual("juros_mensal"),
		multa_rescisao: percentual("multa_rescisao"),
		clausula_fiador: clausula("clausula_fiador"),
		clausula_seguro: clausula("clausula_seguro"),
		clausula_caucao: clausula("clausula_caucao"),
	};
}
