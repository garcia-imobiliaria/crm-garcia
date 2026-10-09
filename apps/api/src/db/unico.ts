/**
 * Retorna a única linha de um resultado de consulta cuja existência já é
 * garantida pelo SQL (RETURNING ou chave verificada). Se faltar, é erro interno.
 */
export function unico<T>(resultado: { rows: T[] }): T {
	const [linha] = resultado.rows;
	if (linha === undefined) throw new Error("Registro esperado não encontrado.");
	return linha;
}
