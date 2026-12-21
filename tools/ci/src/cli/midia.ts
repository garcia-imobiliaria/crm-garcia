// Records the roteiros in e2e/roteiros/ on the seeded stack and turns the videos into GIFs.
// Usage (from the repository root): bun run midia [roteiro...] [--sem-build]
import { spawnSync } from "node:child_process";
import { mkdirSync, readdirSync, rmSync, statSync } from "node:fs";
import { join, resolve } from "node:path";

import {
	argumentosGif,
	argumentosPaleta,
	avisosDoGif,
	duracaoDoFfprobe,
	larguraDoGif,
	nomeDoGif,
	PASTA_BRUTO,
	PASTA_SAIDA,
} from "../midia";

const INICIO_DO_GIF_SEGUNDOS = 0.5;
const VIDEO_BRUTO = /^(?<roteiro>.+)-(?<largura>\d+)\.webm$/;

const raiz = resolve(import.meta.dirname, "../../../..");
const pastaDosTestes = join(raiz, "e2e");
const saida = join(pastaDosTestes, PASTA_SAIDA);
const bruto = join(pastaDosTestes, PASTA_BRUTO);

const argumentos = process.argv.slice(2).filter((argumento) => argumento !== "--");
const semBuild = argumentos.includes("--sem-build");
const roteiros = argumentos.filter((argumento) => !argumento.startsWith("--"));

/**
 * Runs a command, shows its output and stops the whole command when it fails.
 *
 * @param comando - Program and arguments.
 * @param cwd - Folder to run in.
 * @param env - Extra environment variables.
 */
function rodar(comando: string[], cwd: string, env: Record<string, string> = {}): void {
	const [programa, ...resto] = comando;
	if (programa === undefined) return;
	const resultado = spawnSync(programa, resto, {
		cwd,
		env: { ...process.env, ...env },
		stdio: "inherit",
	});
	if (resultado.status !== 0) {
		console.error(`Falhou: ${comando.join(" ")}`);
		process.exit(resultado.status ?? 1);
	}
}

/**
 * Converts one raw video into a GIF with the two-pass palette method.
 *
 * @param video - File name inside the raw folder.
 *
 * @returns The GIF's name, size and duration, or `undefined` when the name is not a roteiro video.
 */
function converter(video: string): { nome: string; bytes: number; segundos: number } | undefined {
	const partes = VIDEO_BRUTO.exec(video)?.groups;
	if (partes?.roteiro === undefined || partes.largura === undefined) return undefined;
	const nome = nomeDoGif(partes.roteiro, Number(partes.largura));
	const opcoes = {
		entrada: join(bruto, video),
		paleta: join(bruto, `${video}.paleta.png`),
		saida: join(saida, nome),
		largura: larguraDoGif(Number(partes.largura)),
		inicioSegundos: INICIO_DO_GIF_SEGUNDOS,
	};
	rodar(["ffmpeg", "-loglevel", "error", ...argumentosPaleta(opcoes)], raiz);
	rodar(["ffmpeg", "-loglevel", "error", ...argumentosGif(opcoes)], raiz);
	const sonda = spawnSync(
		"ffprobe",
		["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", opcoes.saida],
		{ encoding: "utf8" },
	);
	return {
		nome,
		bytes: statSync(opcoes.saida).size,
		segundos: duracaoDoFfprobe(sonda.stdout),
	};
}

if (!semBuild)
	rodar(["bun", "run", "build"], raiz, { NEXT_PUBLIC_GOOGLE_MAPS_API_KEY: "e2e-mapa-local" });

rmSync(saida, { recursive: true, force: true });
rmSync(bruto, { recursive: true, force: true });
mkdirSync(saida, { recursive: true });
mkdirSync(bruto, { recursive: true });

rodar(
	[
		"bunx",
		"playwright",
		"test",
		"--project=midia",
		"--project=midia-celular",
		"--workers=1",
		...roteiros.map((roteiro) => `${roteiro}.roteiro`),
	],
	pastaDosTestes,
	{ MIDIA: "1" },
);

const gifs = readdirSync(bruto)
	.filter((arquivo) => arquivo.endsWith(".webm"))
	.sort()
	.map(converter);
rmSync(bruto, { recursive: true, force: true });

console.log(`\nMídia gerada em ${saida}:`);
for (const arquivo of readdirSync(saida).sort())
	console.log(`  ${arquivo}  ${(statSync(join(saida, arquivo)).size / 1024).toFixed(0)} KB`);
for (const gif of gifs) {
	if (gif === undefined) continue;
	for (const aviso of avisosDoGif(gif)) console.warn(`AVISO: ${aviso}`);
}
console.log("\nPara publicar: bun run midia:publicar -- --pr <número>  (ou --fluxo <nome>)");
