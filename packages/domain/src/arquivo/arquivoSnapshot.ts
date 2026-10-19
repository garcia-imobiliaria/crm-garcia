import type { Executor } from "../comum/tipos";

/** Características do catálogo correspondentes aos códigos informados. */
async function caracteristicas(client: Executor, codigos: string[]) {
	if (!codigos.length) return [];
	return (
		await client.query<{ codigo: string; nome: string; categoria: string; grupo: string | null }>(
			"SELECT codigo,nome,categoria,grupo FROM caracteristicas WHERE codigo=ANY($1::text[]) ORDER BY ordem,codigo",
			[codigos],
		)
	).rows;
}
export { caracteristicas };
