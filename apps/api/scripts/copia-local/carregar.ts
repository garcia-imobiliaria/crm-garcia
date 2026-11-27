// Troca o banco da homologação (branch dev do Neon) pelo despejo anonimizado (F-17), mantendo as
// contas da equipe. Recusa um destino local, pelo pooler, antigo ou com contatos reais. Uso:
//   DESTINO_URL='postgresql://...ep-....neon.tech/neondb?sslmode=require' \
//   DESPEJO=/caminho/copia-anonimizada.dump bun scripts/copia-local/carregar.ts
import { Pool } from "pg";

import { lerDestino, problemasDoDestino, substituirPeloDespejo } from "./banco";
import { rodar, variavel } from "./cli";

await rodar(async () => {
	const url = variavel("DESTINO_URL");
	const despejo = variavel("DESPEJO");
	const pool = new Pool({ connectionString: url, max: 1 });
	try {
		const problemas = problemasDoDestino({ url, ...(await lerDestino(pool)) });
		if (problemas.length) throw new Error(problemas.join(" "));
		console.log("Homologação substituída:", await substituirPeloDespejo(pool, url, despejo));
	} finally {
		await pool.end();
	}
});
