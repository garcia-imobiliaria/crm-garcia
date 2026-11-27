// Prepara a cópia restaurada do Hermano para o esquema atual (F-17). Uso:
//   COPIA_URL=postgresql://postgres:...@127.0.0.1:5442/copia bun scripts/copia-local/preparar.ts
import { Pool } from "pg";

import { exigirLocal, prepararCopia } from "./banco";
import { rodar, variavel } from "./cli";

await rodar(async () => {
	const pool = new Pool({ connectionString: exigirLocal(variavel("COPIA_URL")), max: 1 });
	try {
		await prepararCopia(pool);
		console.log("Cópia preparada: cadastro público e fotos de contatos fora, migrações aplicadas.");
	} finally {
		await pool.end();
	}
});
