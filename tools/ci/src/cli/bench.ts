// Benchmark for runtime and framework upgrades (docs/plan/decisions/releases.md).
// Needs Linux (reads /proc) and the database from `bun run db:up`.
//
//   <bun> tools/ci/src/cli/bench.ts medir [--rodadas 3] [--saida arquivo.json]
//   bun tools/ci/src/cli/bench.ts comparar antes.json depois.json
//
// `medir` builds the panel and starts the seeded test stack with the Bun that runs it
// (`process.execPath`), so run it once with the old Bun binary and once with the new one.
import { spawn } from "node:child_process";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import net from "node:net";
import path from "node:path";
import { parseArgs } from "node:util";

import { medianaDasRodadas, percentil, tabelaComparativa } from "../bench";

import type { Medicao, TemposDaRota } from "../bench";

const raiz = path.resolve(import.meta.dirname, "../../../..");
const pastaWeb = path.join(raiz, "apps/web");

/** Routes measured, signed in as the seeded administrator. */
const ROTAS = ["/login", "/", "/contatos", "/site", "/api/imoveis", "/api/contatos"];
const AQUECIMENTO = 5;
const AMOSTRAS = 30;

/**
 * Runs a command to the end and times it.
 *
 * @param argumentos - Arguments for this Bun.
 * @param cwd - Working directory.
 *
 * @returns Elapsed milliseconds.
 */
async function cronometrar(argumentos: string[], cwd: string): Promise<number> {
	const inicio = performance.now();
	const processo = spawn(process.execPath, argumentos, {
		cwd,
		stdio: ["ignore", "ignore", "inherit"],
	});
	const codigo = await new Promise<number | null>((resolve) => processo.once("exit", resolve));
	if (codigo !== 0) throw new Error(`${argumentos.join(" ")} saiu com código ${String(codigo)}.`);
	return performance.now() - inicio;
}

/**
 * A free TCP port at the time of the call.
 *
 * @returns The port.
 */
async function portaLivre(): Promise<number> {
	const servidor = net.createServer();
	await new Promise<void>((resolve) => servidor.listen(0, "127.0.0.1", resolve));
	const endereco = servidor.address();
	await new Promise((resolve) => servidor.close(resolve));
	if (endereco === null || typeof endereco === "string") throw new Error("Sem porta TCP.");
	return endereco.port;
}

/**
 * Resident memory of a process and all its descendants, from /proc.
 *
 * @param pid - Root process.
 *
 * @returns Megabytes.
 */
function memoriaDaArvore(pid: number): number {
	const filhos = (atual: number): number[] =>
		readdirSync(`/proc/${String(atual)}/task`).flatMap((tarefa) =>
			readFileSync(`/proc/${String(atual)}/task/${tarefa}/children`, "utf8")
				.trim()
				.split(/\s+/)
				.filter(Boolean)
				.map(Number),
		);
	const todos = [pid];
	for (const atual of todos) todos.push(...filhos(atual));
	const kilobytes = todos.reduce((soma, atual) => {
		const linha = /VmRSS:\s+(\d+)/.exec(readFileSync(`/proc/${String(atual)}/status`, "utf8"));
		return soma + Number(linha?.[1] ?? 0);
	}, 0);
	return kilobytes / 1024;
}

/**
 * Signs in as the seeded administrator.
 *
 * @param base - Panel origin.
 *
 * @returns The `Cookie` header value.
 */
async function entrar(base: string): Promise<string> {
	const resposta = await fetch(`${base}/api/login`, {
		method: "POST",
		headers: {
			"Content-Type": "application/json",
			"Origin": base,
			"X-Forwarded-For": "198.51.100.200",
		},
		body: JSON.stringify({ email: "administrador@teste.example", senha: "Senha-visual-123" }),
	});
	const cookie = resposta.headers.getSetCookie().find((valor) => valor.startsWith("crm_sessao="));
	if (resposta.status !== 200 || !cookie)
		throw new Error(`Login falhou: ${String(resposta.status)}.`);
	return cookie.split(";")[0] ?? "";
}

/**
 * Times sequential requests to a route after a warm-up.
 *
 * @param url - Absolute URL.
 * @param cookie - Session cookie.
 *
 * @returns p50 and p95 in milliseconds.
 */
async function medirRota(url: string, cookie: string): Promise<TemposDaRota> {
	const tempos: number[] = [];
	for (let pedido = 0; pedido < AQUECIMENTO + AMOSTRAS; pedido++) {
		const inicio = performance.now();
		const resposta = await fetch(url, { headers: { Cookie: cookie }, redirect: "manual" });
		await resposta.arrayBuffer();
		if (resposta.status !== 200) throw new Error(`${url} respondeu ${String(resposta.status)}.`);
		if (pedido >= AQUECIMENTO) tempos.push(performance.now() - inicio);
	}
	return { p50_ms: percentil(tempos, 50), p95_ms: percentil(tempos, 95) };
}

/**
 * One run: build, start the seeded stack, measure memory and routes, stop it.
 *
 * @returns The run.
 */
async function rodada(): Promise<Medicao> {
	const nextBin = path.join(pastaWeb, "node_modules/next/dist/bin/next");
	const build_ms = await cronometrar(["--bun", nextBin, "build"], pastaWeb);

	const porta = await portaLivre();
	const inicio = performance.now();
	// From apps/api, so Bun loads its .env (database address), as `bun run test:ambiente` does.
	const pilha = spawn(process.execPath, ["test/support/servidor-e2e.ts"], {
		cwd: path.join(raiz, "apps/api"),
		env: { ...process.env, E2E_SEED: "1", E2E_PORTA: String(porta) },
		stdio: ["ignore", "pipe", "inherit"],
	});
	let saida = "";
	await new Promise<void>((resolve, reject) => {
		pilha.stdout.on("data", (dados) => {
			saida += String(dados);
			if (saida.includes("Ambiente de teste pronto")) resolve();
		});
		pilha.once("exit", (codigo) => {
			reject(new Error(`Pilha saiu com ${String(codigo)}:\n${saida}`));
		});
	});
	const semeadura = Number(/Dados de exemplo criados em (\d+) ms/.exec(saida)?.[1] ?? 0);
	const inicio_ms = performance.now() - inicio - semeadura;

	try {
		const base = `http://localhost:${String(porta)}`;
		const cookie = await entrar(base);
		const pid = pilha.pid ?? 0;
		const memoria_ociosa_mb = memoriaDaArvore(pid);
		const rotas: Record<string, TemposDaRota> = {};
		for (const rota of ROTAS) rotas[rota] = await medirRota(`${base}${rota}`, cookie);
		return {
			bun: Bun.version,
			build_ms,
			inicio_ms,
			memoria_ociosa_mb,
			memoria_apos_carga_mb: memoriaDaArvore(pid),
			rotas,
		};
	} finally {
		const encerrada = new Promise((resolve) => pilha.once("exit", resolve));
		pilha.kill("SIGTERM");
		await encerrada;
	}
}

const { values: opcoes, positionals: posicionais } = parseArgs({
	allowPositionals: true,
	options: { rodadas: { type: "string", default: "3" }, saida: { type: "string" } },
});
const [comando, ...arquivos] = posicionais;

if (comando === "medir") {
	const rodadas: Medicao[] = [];
	for (let numero = 1; numero <= Number(opcoes.rodadas); numero++) {
		console.error(`Bun ${Bun.version}: rodada ${String(numero)} de ${opcoes.rodadas}...`);
		rodadas.push(await rodada());
	}
	const resultado = JSON.stringify({ rodadas, mediana: medianaDasRodadas(rodadas) }, null, "\t");
	if (opcoes.saida) writeFileSync(opcoes.saida, `${resultado}\n`);
	console.log(resultado);
} else if (comando === "comparar" && arquivos.length === 2) {
	const [antes, depois] = arquivos.map(
		(arquivo) => (JSON.parse(readFileSync(arquivo, "utf8")) as { mediana: Medicao }).mediana,
	);
	if (!antes || !depois) process.exit(1);
	console.log(tabelaComparativa(antes, depois));
} else {
	console.error(
		"Uso: bench.ts medir [--rodadas 3] [--saida arquivo.json] | comparar antes.json depois.json",
	);
	process.exit(1);
}
