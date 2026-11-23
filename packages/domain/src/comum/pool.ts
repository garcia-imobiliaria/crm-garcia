// Pool de conexões com o PostgreSQL, compartilhado por toda a API. A conexão vem do ambiente
// (`DATABASE_URL` ou `DB_*`), lida por `@crm/database`.
import { Pool } from "pg";

import { opcoesPool } from "@crm/database";

const pool = new Pool(opcoesPool(process.env));

pool.on("error", (erro) => {
	console.error("Erro inesperado no pool do PostgreSQL:", erro);
});

export default pool;
