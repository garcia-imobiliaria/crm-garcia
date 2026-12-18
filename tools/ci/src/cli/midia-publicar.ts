// Publishes e2e/midia-saida/ to the orphan branch `midia` and prints the Markdown to paste.
// Usage (from the repository root): bun run midia:publicar -- --pr <n> [--etapa antes|depois]
//                                   bun run midia:publicar -- --fluxo <nome>
import { execFileSync } from "node:child_process";
import { readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";

import { PASTA_SAIDA } from "../midia";
import { publicarNaBranch } from "../midia-git";
import {
	blocoMarkdown,
	BRANCH_DE_MIDIA,
	destinoDaMidia,
	repositorioDoRemote,
	validarArquivos,
} from "../midia-publicar";

const raiz = resolve(import.meta.dirname, "../../../..");
const pasta = join(raiz, "e2e", PASTA_SAIDA);

const { values } = parseArgs({
	args: process.argv.slice(2).filter((argumento) => argumento !== "--"),
	options: {
		pr: { type: "string" },
		fluxo: { type: "string" },
		etapa: { type: "string" },
	},
});

try {
	const destino = destinoDaMidia(values);
	const arquivos = readdirSync(pasta).map((nome) => ({
		nome,
		bytes: statSync(join(pasta, nome)).size,
	}));
	const problemas = validarArquivos(arquivos);
	if (problemas.length > 0) {
		for (const problema of problemas) console.error(`- ${problema}`);
		process.exit(1);
	}
	const repositorio = repositorioDoRemote(
		execFileSync("git", ["remote", "get-url", "origin"], { cwd: raiz, encoding: "utf8" }),
	);
	const rotulo = values.pr === undefined ? `fluxo ${values.fluxo ?? ""}` : `pr ${values.pr}`;
	const etapa = values.etapa === undefined ? "" : ` (${values.etapa})`;
	const publicou = publicarNaBranch({
		repositorio: raiz,
		destino,
		pasta,
		mensagem: `media: ${rotulo}${etapa}`,
	});
	console.log(
		publicou ?
			`Publicado em ${BRANCH_DE_MIDIA}:${destino}.\n`
		:	`${BRANCH_DE_MIDIA}:${destino} já tinha estes arquivos.\n`,
	);
	console.log(
		blocoMarkdown({ repositorio, destino, arquivos: arquivos.map((arquivo) => arquivo.nome) }),
	);
} catch (erro) {
	console.error(erro instanceof Error ? erro.message : String(erro));
	process.exit(1);
}
