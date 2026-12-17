import { vendaArea } from "@crm/shared";

import { EQUIPE, exigirPerfil, GESTAO } from "../acesso/perfis";
import { registrarFechamentoNaTransacao } from "../arquivo/servico";
import { emTransacao } from "../comum/conexao";
import { ErroDominio } from "../comum/erros";

import * as repositorio from "./repositorio";
import { concluirVenda, prepararVenda } from "./repositorio";

import type { FichaArea } from "@crm/shared";

import type { Usuario } from "../comum/tipos";

/** Uma venda só é concluída se todos os imóveis puderem ser fechados. */
export async function negociar(usuario: Usuario, id: string, entrada: unknown) {
	exigirPerfil(usuario, ...GESTAO);
	const validado = vendaArea.safeParse(entrada);
	if (!validado.success)
		throw new ErroDominio("Informe data válida, comprador e valores da venda.");
	const dados = validado.data;
	const hoje = new Intl.DateTimeFormat("en-CA", {
		timeZone: "America/Sao_Paulo",
		year: "numeric",
		month: "2-digit",
		day: "2-digit",
	}).format(new Date());
	if (dados.data > hoje) throw new ErroDominio("A data da venda não pode ser futura.");
	const compradorDe = (item: (typeof dados.imoveis)[number]) =>
		dados.modo === "area" ? (dados.comprador ?? "") : (item.comprador ?? "");
	return emTransacao(async ({ banco, executor }) => {
		const ids = await prepararVenda(
			executor,
			usuario,
			id,
			dados.versao,
			dados.modo === "area" ? [dados.comprador ?? ""] : dados.imoveis.map(compradorDe),
		);
		if (JSON.stringify(ids) !== JSON.stringify(dados.imoveis.map((item) => item.id).sort()))
			throw new ErroDominio(
				"Confira os valores de todos os imóveis vinculados. A lista de vínculos pode ter mudado.",
				409,
			);
		const eventos = [];
		for (const item of [...dados.imoveis].sort((esquerda, direita) =>
			esquerda.id.localeCompare(direita.id),
		)) {
			const evento = await registrarFechamentoNaTransacao(banco, usuario, item.id, {
				modalidade: "venda",
				data_evento: dados.data,
				valor: item.valor,
				atualizado_em: item.atualizado_em,
			});
			eventos.push({ ...item, comprador: compradorDe(item), ...evento });
		}
		await concluirVenda(executor, usuario, id, {
			data: dados.data,
			modo: dados.modo,
			comprador: dados.comprador,
			imoveis: eventos,
			valor:
				dados.imoveis.length ?
					dados.imoveis.reduce((total, item) => total + Math.round(item.valor * 100), 0) / 100
				:	dados.valor,
		});
		return { sucesso: true };
	});
}

/**
 * Conta uma abertura do Street View no mês.
 *
 * @param usuario - Quem abre.
 *
 * @returns O uso do mês, ou `undefined` quando o limite mensal acabou.
 */
export async function reservarVistaRua(usuario: Usuario) {
	exigirPerfil(usuario, ...EQUIPE);
	return repositorio.reservarVistaRua();
}

/**
 * Uso do Street View no mês e os avisos emitidos, para o administrador.
 *
 * @param usuario - Quem consulta.
 *
 * @returns O uso e os avisos.
 */
export async function avisosVistaRua(usuario: Usuario) {
	exigirPerfil(usuario, "administrador");
	return repositorio.avisosVistaRua();
}

/**
 * Pins visíveis ao usuário.
 *
 * @param usuario - Quem consulta.
 *
 * @returns Os pins.
 */
export async function listarPins(usuario: Usuario) {
	exigirPerfil(usuario, ...EQUIPE);
	return repositorio.listarPins(usuario);
}

/**
 * Cria um pin do usuário.
 *
 * @param usuario - Dono do pin.
 * @param nome - Nome do pin.
 * @param ponto - Longitude e latitude.
 */
export async function criarPin(usuario: Usuario, nome: string, ponto: [number, number]) {
	exigirPerfil(usuario, ...EQUIPE);
	await repositorio.criarPin(usuario, nome, ponto);
}

/**
 * Renomeia um pin que o usuário pode editar.
 *
 * @param usuario - Quem renomeia.
 * @param id - Id do pin.
 * @param nome - Nome novo.
 *
 * @returns `true` quando o pin foi renomeado.
 */
export async function alterarPin(usuario: Usuario, id: string, nome: string) {
	exigirPerfil(usuario, ...EQUIPE);
	return repositorio.alterarPin(usuario, id, nome);
}

/**
 * Exclui um pin que o usuário pode excluir.
 *
 * @param usuario - Quem exclui.
 * @param id - Id do pin.
 *
 * @returns `true` quando o pin foi excluído.
 */
export async function excluirPin(usuario: Usuario, id: string) {
	exigirPerfil(usuario, ...EQUIPE);
	return repositorio.excluirPin(usuario, id);
}

/**
 * Usuários que podem receber acesso às áreas.
 *
 * @param usuario - Quem consulta.
 *
 * @returns Os usuários.
 */
export async function equipe(usuario: Usuario) {
	exigirPerfil(usuario, ...EQUIPE);
	return repositorio.equipe(usuario);
}

/**
 * Áreas visíveis ao usuário.
 *
 * @param usuario - Quem consulta.
 *
 * @returns As fichas das áreas.
 */
export async function listarAreas(usuario: Usuario) {
	exigirPerfil(usuario, ...EQUIPE);
	return repositorio.areas(usuario);
}

/**
 * Cria ou altera uma área.
 *
 * @param usuario - Quem grava.
 * @param dados - Área validada, com a versão lida.
 *
 * @returns A nova versão, ou `undefined` quando a versão enviada está desatualizada.
 */
export async function salvarArea(usuario: Usuario, dados: Omit<FichaArea, "editavel">) {
	exigirPerfil(usuario, ...EQUIPE);
	return repositorio.salvar(usuario, dados);
}

/**
 * Exclui a área na versão informada.
 *
 * @param usuario - Quem exclui.
 * @param id - Id da área.
 * @param versao - Versão lida.
 *
 * @returns `true` quando a área foi excluída.
 */
export async function excluirArea(usuario: Usuario, id: string, versao: number) {
	exigirPerfil(usuario, ...EQUIPE);
	return repositorio.excluirArea(usuario, id, versao);
}

/**
 * Revisões da área.
 *
 * @param usuario - Quem consulta.
 * @param id - Id da área.
 *
 * @returns As revisões.
 */
export async function historico(usuario: Usuario, id: string) {
	exigirPerfil(usuario, ...EQUIPE);
	return repositorio.historico(usuario, id);
}

/**
 * Imóveis que podem ser vinculados à área.
 *
 * @param usuario - Quem consulta.
 * @param id - Id da área.
 *
 * @returns Os imóveis.
 */
export async function opcoesImoveis(usuario: Usuario, id: string) {
	exigirPerfil(usuario, ...EQUIPE);
	return repositorio.opcoes(usuario, id);
}

/**
 * Inclui ou retira um imóvel da área.
 *
 * @param usuario - Quem altera.
 * @param id - Id da área.
 * @param imovel - Id do imóvel.
 * @param incluir - Inclui quando `true`, retira quando `false`.
 *
 * @returns `true` quando o vínculo mudou; `false` fora do alcance do usuário.
 */
export async function vincularImovel(
	usuario: Usuario,
	id: string,
	imovel: string,
	incluir: boolean,
) {
	exigirPerfil(usuario, ...EQUIPE);
	return repositorio.vincular(usuario, id, imovel, incluir);
}
