import pool from "./pool";

import type { PoolClient } from "pg";

/** Executa `executar` numa transação: confirma no sucesso e desfaz em qualquer erro. */
export default async function transacao<T>(
	executar: (client: PoolClient) => Promise<T>,
): Promise<T> {
	const client = await pool.connect();
	try {
		await client.query("BEGIN");
		const resultado = await executar(client);
		await client.query("COMMIT");
		return resultado;
	} catch (erro) {
		try {
			await client.query("ROLLBACK");
		} catch {
			/* Mantém o erro original. */
		}
		throw erro;
	} finally {
		client.release();
	}
}
