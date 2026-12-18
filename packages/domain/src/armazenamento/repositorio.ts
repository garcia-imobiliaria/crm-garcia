// Consultas da tabela `objetos`.
import type { Executor } from "../comum/tipos";

/**
 * Tabelas que apontam para objetos (`objeto_id`). Um teste compara a lista com as chaves
 * estrangeiras do banco: uma tabela nova que guarde arquivos entra aqui.
 */
export const REFERENCIAS = [
	"imovel_fotos",
	"arquivo_fotos",
	"imovel_documentos",
	"contato_documentos",
	"contato_fotos",
	"contrato_documentos",
	"cadastro_documentos",
] as const;

/** Condição sobre `o` (o objeto) verdadeira quando nada o referencia. */
const SOLTO = REFERENCIAS.map(
	(tabela) => `NOT EXISTS (SELECT 1 FROM ${tabela} WHERE objeto_id = o.id)`,
).join(" AND ");

/**
 * Insere o objeto se o total guardado, com ele, não passar do limite. A trava de transação
 * serializa as inserções, para que duas não passem juntas do limite; a soma vem num comando
 * seguinte, que já vê as inserções confirmadas enquanto esperava.
 *
 * @param executor - Transação em curso, confirmada logo depois.
 * @param objeto - Id, chave, tipo, tamanho, hash e o limite em bytes.
 * @param objeto.id - Id do objeto.
 * @param objeto.chave - Chave no armazenamento.
 * @param objeto.tipo - Tipo MIME.
 * @param objeto.tamanho - Tamanho em bytes.
 * @param objeto.hash - SHA-256 em hexadecimal.
 * @param objeto.limite - Total máximo em bytes.
 *
 * @returns `true` se coube e foi inserido.
 */
export async function inserirSeCouber(
	executor: Executor,
	objeto: {
		id: string;
		chave: string;
		tipo: string;
		tamanho: number;
		hash: string;
		limite: number;
	},
): Promise<boolean> {
	await executor.query("SELECT pg_advisory_xact_lock(hashtext('objetos_limite'))");
	const { rowCount } = await executor.query(
		`INSERT INTO objetos (id, chave, tipo, tamanho, hash)
		SELECT $1::uuid, $2::text, $3::text, $4::bigint, $5::text
		WHERE (SELECT COALESCE(sum(tamanho), 0) FROM objetos) + $4::bigint <= $6::bigint`,
		[objeto.id, objeto.chave, objeto.tipo, objeto.tamanho, objeto.hash, objeto.limite],
	);
	return rowCount === 1;
}

/**
 * Objeto pelo id.
 *
 * @param executor - Conexão.
 * @param id - Id do objeto.
 *
 * @returns Chave, tipo e tamanho, ou `undefined`.
 */
export async function buscar(executor: Executor, id: string) {
	if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) return undefined;
	const { rows } = await executor.query<{ chave: string; tipo: string; tamanho: string }>(
		"SELECT chave, tipo, tamanho FROM objetos WHERE id = $1",
		[id],
	);
	const [objeto] = rows;
	return objeto && { chave: objeto.chave, tipo: objeto.tipo, tamanho: Number(objeto.tamanho) };
}

/**
 * Trava o objeto se nada o referencia. A trava espera referências que estejam sendo gravadas.
 *
 * @param executor - Transação em curso.
 * @param id - Id do objeto.
 *
 * @returns A chave, ou `undefined` se o objeto não existe ou ainda é usado.
 */
export async function travarSeSolto(executor: Executor, id: string) {
	const { rows } = await executor.query<{ chave: string }>(
		"SELECT o.chave FROM objetos o WHERE o.id = $1 FOR UPDATE",
		[id],
	);
	if (!rows[0]) return undefined;
	const { rows: soltos } = await executor.query<{ chave: string }>(
		`SELECT o.chave FROM objetos o WHERE o.id = $1 AND ${SOLTO}`,
		[id],
	);
	return soltos[0];
}

/**
 * Apaga a linha do objeto.
 *
 * @param executor - Conexão ou transação.
 * @param id - Id do objeto.
 */
export async function apagar(executor: Executor, id: string) {
	await executor.query("DELETE FROM objetos WHERE id = $1", [id]);
}

/**
 * Objetos de um prefixo sem referências e mais velhos que a idade dada.
 *
 * @param executor - Conexão.
 * @param prefixo - Início da chave, com a barra.
 * @param minutos - Idade mínima.
 *
 * @returns Os ids.
 */
export async function soltosAntigos(executor: Executor, prefixo: string, minutos: number) {
	const { rows } = await executor.query<{ id: string }>(
		`SELECT o.id FROM objetos o
		WHERE starts_with(o.chave, $1) AND o.criado_em < now() - make_interval(mins => $2) AND ${SOLTO}
		ORDER BY o.criado_em LIMIT 500`,
		[prefixo, minutos],
	);
	return rows.map((linha) => linha.id);
}
