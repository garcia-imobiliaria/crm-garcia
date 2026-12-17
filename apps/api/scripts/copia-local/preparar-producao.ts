// Prepara a cópia do Hermano para a produção (M1-07; deploy/PRODUCAO.md, 2.7) e grava
// `carga.sql` e `fotos.tar` na pasta de saída. Só contagens no log. Uso:
//   COPIA_URL=postgresql://postgres:...@127.0.0.1:5442/copia PASTA=~/copia-hermano \
//   SAIDA=~/copia-hermano/producao bun scripts/copia-local/preparar-producao.ts
import path from "node:path";

import { abrirPool, exigirLocal } from "./banco";
import { rodar, variavel } from "./cli";
import { gravarCarga, prepararParaProducao } from "./producao";

await rodar(async () => {
	const url = exigirLocal(variavel("COPIA_URL"));
	const saida = variavel("SAIDA");
	const pool = abrirPool(url);
	try {
		const resumo = await prepararParaProducao(pool, {
			pasta: variavel("PASTA"),
			uploads: path.join(saida, "uploads"),
		});
		console.log("Cópia preparada:", resumo);
		await gravarCarga({ url, saida });
		console.log(
			`Carga gravada: ${path.join(saida, "carga.sql")} e ${path.join(saida, "fotos.tar")}.`,
		);
	} finally {
		await pool.end();
	}
});
