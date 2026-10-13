import type { DadosComplementares, Executor, ProprietarioVinculado, Usuario } from "../tipos";

const uuid = (v: unknown): v is string =>
	typeof v === "string" && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(v);

/** Chaves de `dados_complementares` que apontam para contatos (captador e corretores). */
const campos: string[] = ["corretores", "captador_contato_id"];

/**
 * Valida o formato de um campo de contatos vinculados em `dados_complementares`.
 *
 * @param k - Chave (`corretores` ou `captador_contato_id`).
 * @param valor - Valor enviado.
 *
 * @returns Verdadeiro quando o formato é válido.
 */
function validarCampo(k: string, valor: unknown): boolean {
	if (k === "captador_contato_id") return valor === null || uuid(valor);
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
		(x): x is ProprietarioVinculado =>
			typeof x === "object" &&
			x !== null &&
			"id" in x &&
			"percentual" in x &&
			uuid(x.id) &&
			typeof x.percentual === "number" &&
			Number.isFinite(x.percentual) &&
			x.percentual > 0 &&
			x.percentual <= 100 &&
			Math.abs(x.percentual * 100 - Math.round(x.percentual * 100)) < 0.001,
	);
	return (
		validos.length === lista.length &&
		new Set(validos.map((x) => x.id)).size === validos.length &&
		(!validos.length || Math.abs(validos.reduce((n, x) => n + x.percentual, 0) - 100) < 0.001)
	);
}

/**
 * Confere se proprietários, captador e corretores existem e, para corretores, se estão acessíveis.
 *
 * @param client - Conexão ou transação.
 * @param dados - Corpo do imóvel com `proprietarios` e `dados_complementares`.
 * @param dados.proprietarios - Proprietários enviados.
 * @param dados.dados_complementares - Dados complementares enviados.
 * @param usuario - Usuário que grava; um corretor só vincula contatos acessíveis.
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
	const d = dados.dados_complementares;
	const ids = [
		...(dados.proprietarios ?? []).map((x) => x.id),
		...(d?.corretores ?? []),
		d?.captador_contato_id,
	].filter(Boolean);
	if (!ids.length) return [];
	const r = await client.query<{ id: string }>(
		`SELECT c.id FROM contatos c WHERE c.id=ANY($1::uuid[]) ${usuario?.perfil === "corretor" ? `AND (c.criado_por=$2 OR EXISTS(SELECT 1 FROM imovel_proprietarios ip JOIN imoveis i ON i.id=ip.imovel_id WHERE ip.contato_id=c.id AND i.criado_por=$2) OR EXISTS(SELECT 1 FROM imoveis i WHERE i.criado_por=$2 AND (i.dados_complementares->>'captador_contato_id'=c.id::text OR i.dados_complementares->'corretores' ? c.id::text)))` : ""}`,
		[...[ids], ...(usuario?.perfil === "corretor" ? [usuario.id] : [])],
	);
	return ids.some((id) => !r.rows.some((c) => c.id === id))
		? ["Contato vinculado não encontrado ou sem acesso."]
		: [];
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
	for (const p of proprietarios)
		await client.query(
			"INSERT INTO imovel_proprietarios(imovel_id,contato_id,percentual) VALUES($1,$2,$3)",
			[id, p.id, p.percentual],
		);
}
export { campos, validarCampo, validarProprietarios, validar, salvarProprietarios };
