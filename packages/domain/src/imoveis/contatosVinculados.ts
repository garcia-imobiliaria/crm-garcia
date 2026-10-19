import { filtro, parametrosFiltro } from "../acesso/acessoContatos";

import type { DadosComplementares, Executor, ProprietarioVinculado, Usuario } from "../comum/tipos";

const uuid = (valor: unknown): valor is string =>
	typeof valor === "string" && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(valor);

/** Chaves de `dados_complementares` que apontam para contatos (captador e corretores). */
const campos: string[] = ["corretores", "captador_contato_id"];

/**
 * Valida o formato de um campo de contatos vinculados em `dados_complementares`.
 *
 * @param campo - Chave (`corretores` ou `captador_contato_id`).
 * @param valor - Valor enviado.
 *
 * @returns Verdadeiro quando o formato é válido.
 */
function validarCampo(campo: string, valor: unknown): boolean {
	if (campo === "captador_contato_id") return valor === null || uuid(valor);
	return (
		Array.isArray(valor) &&
		valor.length <= 30 &&
		valor.every(uuid) &&
		new Set(valor).size === valor.length
	);
}

/**
 * Valida a lista de proprietários enviada no corpo do imóvel: contatos distintos com participação
 * acima de 0 e até 100, com no máximo duas casas, somando 100%. Lista vazia remove os vínculos.
 *
 * @param valor - Valor enviado em `proprietarios`.
 *
 * @returns Verdadeiro quando a lista é válida.
 */
function validarProprietarios(valor: unknown): valor is ProprietarioVinculado[] {
	if (!Array.isArray(valor) || valor.length > 30) return false;
	const lista: unknown[] = valor;
	const validos = lista.filter(
		(item): item is ProprietarioVinculado =>
			typeof item === "object" &&
			item !== null &&
			"id" in item &&
			"percentual" in item &&
			uuid(item.id) &&
			typeof item.percentual === "number" &&
			Number.isFinite(item.percentual) &&
			item.percentual > 0 &&
			item.percentual <= 100 &&
			Math.abs(item.percentual * 100 - Math.round(item.percentual * 100)) < 0.001,
	);
	return (
		validos.length === lista.length &&
		new Set(validos.map((proprietario) => proprietario.id)).size === validos.length &&
		(!validos.length ||
			Math.abs(validos.reduce((soma, proprietario) => soma + proprietario.percentual, 0) - 100) <
				0.001)
	);
}

/**
 * Confere se proprietários, captador e corretores existem e se o usuário acessa cada um.
 *
 * @param client - Conexão ou transação.
 * @param dados - Corpo do imóvel com `proprietarios` e `dados_complementares`.
 * @param dados.proprietarios - Proprietários enviados.
 * @param dados.dados_complementares - Dados complementares enviados.
 * @param usuario - Usuário que grava; sem usuário (importação), só a existência é conferida.
 *
 * @returns Mensagens de erro; vazia quando todos existem e são acessíveis.
 */
async function validar(
	client: Executor,
	dados: {
		proprietarios?: ProprietarioVinculado[];
		dados_complementares?: Partial<DadosComplementares> | null;
	},
	usuario?: Usuario,
): Promise<string[]> {
	const complementos = dados.dados_complementares;
	const ids = [
		...(dados.proprietarios ?? []).map((proprietario) => proprietario.id),
		...(complementos?.corretores ?? []),
		complementos?.captador_contato_id,
	].filter(Boolean);
	if (!ids.length) return [];
	const resultado = await client.query<{ id: string }>(
		`SELECT c.id FROM contatos c WHERE c.id=ANY($1::uuid[]) AND ${usuario ? filtro(usuario, "c", "$2") : "TRUE"}`,
		[ids, ...(usuario ? parametrosFiltro(usuario) : [])],
	);
	return ids.some((id) => !resultado.rows.some((contato) => contato.id === id)) ?
			["Contato vinculado não encontrado ou sem acesso."]
		:	[];
}

/**
 * Substitui os proprietários do imóvel (`imovel_proprietarios`) quando a lista foi enviada.
 *
 * @param client - Transação em curso.
 * @param id - Id do imóvel.
 * @param proprietarios - Nova lista; `undefined` mantém a atual.
 */
async function salvarProprietarios(
	client: Executor,
	id: string,
	proprietarios: ProprietarioVinculado[] | undefined,
): Promise<void> {
	if (!proprietarios) return;
	await client.query("DELETE FROM imovel_proprietarios WHERE imovel_id=$1", [id]);
	for (const proprietario of proprietarios)
		await client.query(
			"INSERT INTO imovel_proprietarios(imovel_id,contato_id,percentual) VALUES($1,$2,$3)",
			[id, proprietario.id, proprietario.percentual],
		);
}
export { campos, validarCampo, validarProprietarios, validar, salvarProprietarios };
