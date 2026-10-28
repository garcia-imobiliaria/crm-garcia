import { once } from "node:events";

import type { Express } from "express";

/**
 * Serves an Express app on a free local port while `uso` runs, so a test exercises middleware
 * and controllers through real requests instead of hand-made `req`/`res` objects.
 *
 * @param app - App under test.
 * @param uso - Receives the base URL (`http://127.0.0.1:<porta>`).
 *
 * @returns What `uso` returns.
 */
export async function comServidor<T>(app: Express, uso: (base: string) => Promise<T>): Promise<T> {
	const servidor = app.listen(0, "127.0.0.1");
	await once(servidor, "listening");
	const endereco = servidor.address();
	if (endereco === null || typeof endereco === "string")
		throw new Error("Servidor de teste sem porta TCP.");
	try {
		return await uso(`http://127.0.0.1:${String(endereco.port)}`);
	} finally {
		servidor.close();
	}
}
