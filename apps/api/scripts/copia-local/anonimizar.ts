// Anonimiza a cópia local já preparada (F-17). Só mostra contagens. Uso:
//   COPIA_URL=postgresql://postgres:...@127.0.0.1:5442/copia bun scripts/copia-local/anonimizar.ts
import { randomUUID } from "node:crypto";

import { Pool } from "pg";

import { anonimizarCopia, exigirLocal } from "./banco";
import { rodar, variavel } from "./cli";

await rodar(async () => {
	const pool = new Pool({ connectionString: exigirLocal(variavel("COPIA_URL")), max: 1 });
	try {
		const resumo = await anonimizarCopia(pool, await Bun.password.hash(randomUUID()));
		console.log("Cópia anonimizada:", resumo);
	} finally {
		await pool.end();
	}
});
