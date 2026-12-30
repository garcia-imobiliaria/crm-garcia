// Contagem de acessos do site: quantas vezes a página de um imóvel abre e quantas vezes tocam num
// botão de contato, sem guardar quem foi (docs/plan/decisions/contagem-de-acessos.md).
import { siteEventInput } from "@crm/shared";

import { conexaoPadrao } from "../comum/conexao";
import { ErroDominio } from "../comum/erros";

import * as repositorio from "./repositorio";

import type { PropertyAccesses } from "@crm/shared";

import type { Executor } from "../comum/tipos";

const formatoDoDia = new Intl.DateTimeFormat("en-CA", {
	timeZone: "America/Fortaleza",
	year: "numeric",
	month: "2-digit",
	day: "2-digit",
});

/**
 * Dia de João Pessoa em que um instante cai.
 *
 * @param instante - Momento do acesso.
 *
 * @returns O dia, como `AAAA-MM-DD`.
 */
export const diaEmJoaoPessoa = (instante: Date): string => formatoDoDia.format(instante);

/**
 * Conta um acesso ao site. Um imóvel fora do site não conta, e quem chama não fica sabendo.
 *
 * @param corpo - Corpo recebido, ainda sem validar.
 */
export async function registrar(corpo: unknown): Promise<void> {
	const evento = siteEventInput.safeParse(corpo);
	if (!evento.success) throw new ErroDominio("Acesso inválido.");
	const visita = evento.data.evento === "visualizacao";
	await repositorio.somar(
		conexaoPadrao().executor,
		diaEmJoaoPessoa(new Date()),
		{ visualizacoes: visita ? 1 : 0, contatos: visita ? 0 : 1 },
		evento.data.imovel_id,
	);
}

/**
 * Acessos de um imóvel, para a ficha do painel.
 *
 * @param executor - Conexão.
 * @param imovelId - Id do imóvel.
 *
 * @returns Visualizações e cliques de contato, e desde quando o site conta.
 */
export async function doImovel(executor: Executor, imovelId: string): Promise<PropertyAccesses> {
	const somas = await repositorio.somasDoImovel(executor, imovelId, diaEmJoaoPessoa(new Date()));
	return {
		visualizacoes: {
			total: somas?.visualizacoes ?? 0,
			ultimos_30_dias: somas?.visualizacoes_recentes ?? 0,
		},
		contatos: { total: somas?.contatos ?? 0, ultimos_30_dias: somas?.contatos_recentes ?? 0 },
		desde: somas?.desde ?? null,
	};
}
