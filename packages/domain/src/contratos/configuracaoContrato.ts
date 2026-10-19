import { LEASE_INDEXES } from "@crm/shared";

import { ErroContrato } from "./validacaoContrato";

import type { AgreementSettingsData } from "@crm/shared";

// Configuração padrão dos contratos de locação: índice, prazo, multas e cláusulas de garantia.

/**
 * Valida a configuração enviada pela gestão.
 *
 * @param corpo - Dados recebidos.
 *
 * @returns A configuração normalizada.
 */
export function validarConfiguracao(corpo: unknown): AgreementSettingsData {
	if (typeof corpo !== "object" || corpo === null) throw new ErroContrato("Configuração inválida.");
	const dados: Record<string, unknown> = { ...corpo };
	const indice = LEASE_INDEXES.find((opcao) => opcao === dados.indice_reajuste);
	if (!indice) throw new ErroContrato("Selecione o índice de reajuste.");
	const prazo = Number(dados.prazo_meses);
	if (!Number.isInteger(prazo) || prazo < 1 || prazo > 120)
		throw new ErroContrato("Prazo padrão: informe entre 1 e 120 meses.");
	const percentual = (campo: string) => {
		const valor =
			typeof dados[campo] === "string" || typeof dados[campo] === "number" ?
				String(dados[campo]).trim()
			:	"";
		if (valor && !/^\d{1,3}(\.\d{1,2})?$/.test(valor))
			throw new ErroContrato("Revise os valores de multa e juros.");
		return valor;
	};
	const clausula = (campo: string) => {
		const valor = dados[campo];
		if (typeof valor !== "string" || !valor.trim() || valor.length > 10000)
			throw new ErroContrato(
				"Preencha as três cláusulas de garantia (até 10.000 caracteres cada).",
			);
		return valor.trim();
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
