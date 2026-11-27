// Compara a cópia anonimizada com a bruta e, só se nenhum dado real sobrou, grava o despejo que
// vai para a nuvem (F-17). Só mostra contagens. Uso:
//   BRUTO_URL=postgresql://...@127.0.0.1:5442/bruto COPIA_URL=postgresql://...@127.0.0.1:5442/copia \
//   DESPEJO=/caminho/fora-do-repositorio/copia-anonimizada.dump bun scripts/copia-local/verificar.ts
import { Pool } from "pg";

import { exigirLocal, verificarEDespejar } from "./banco";
import { rodar, variavel } from "./cli";

await rodar(async () => {
	const urlCopia = exigirLocal(variavel("COPIA_URL"));
	const bruto = new Pool({ connectionString: exigirLocal(variavel("BRUTO_URL")), max: 1 });
	const copia = new Pool({ connectionString: urlCopia, max: 1 });
	try {
		const saida = variavel("DESPEJO");
		const sobreviventes = await verificarEDespejar({ bruto, copia, urlCopia, saida });
		if (sobreviventes.identificadores || sobreviventes.nomes)
			throw new Error(
				`Nada foi gravado: sobraram ${String(sobreviventes.identificadores)} identificador(es) e ${String(sobreviventes.nomes)} nome(s) reais.`,
			);
		console.log(`Nenhum dado real sobrou. Despejo gravado em ${saida}.`);
	} finally {
		await Promise.all([bruto.end(), copia.end()]);
	}
});
