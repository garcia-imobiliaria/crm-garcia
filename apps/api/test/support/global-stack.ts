// Sobe uma única pilha (painel compilado + API + banco descartável) para todos os testes `stack`.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { PERFIS } from "@crm/shared";
import {
	emailTeste,
	mailpitAvailable,
	parseHits,
	seedBaseline,
	SENHA_TESTE,
	StackClient,
	summarizeSeed,
	uncoveredRoutes,
} from "@crm/testing";

import type { TestProject } from "vitest/node";

import type { SeedManifest } from "@crm/testing";

import type { Ambiente } from "./ambiente";

declare module "vitest" {
	export interface ProvidedContext {
		baseUrl: string;
		jwtSecret: string;
		/** Name of the disposable database holding the stack's data. */
		banco: string;
		/** Folder where the API stores uploaded photos. */
		uploadDir: string;
		/** What the baseline seed created. */
		seed: SeedManifest;
		/** Session cookie value of the seeded account of each profile. */
		cookies: Record<string, string>;
	}
}

let ambiente: Ambiente | undefined;
let hitLog: string | undefined;

/**
 * Starts the stack and shares its address and JWT secret with the test files.
 *
 * @param project - Vitest project that receives the provided values.
 */
export async function setup(project: TestProject): Promise<void> {
	// O globalSetup roda no processo principal do Vitest, que não recebe o .env carregado pelo Bun;
	// a API lê o ambiente ao ser importada, por isso `./ambiente` só é importado depois.
	const env = path.resolve(import.meta.dirname, "../../.env");
	if (fs.existsSync(env)) process.loadEnvFile(env);
	const { subirAmbiente } = await import("./ambiente");
	const build = path.resolve(import.meta.dirname, "../../../web/.next/BUILD_ID");
	if (!fs.existsSync(build))
		throw new Error("O painel não foi compilado. Rode `bun run build` antes dos testes de pilha.");
	if (!(await mailpitAvailable()))
		throw new Error("Mailpit indisponível. Rode `bun run db:up` (SMTP 1025, interface 8025).");
	// Contato público do feed OLX, lido pela API a cada exportação.
	process.env.OLX_CONTATO_NOME = "Contato público de teste";
	process.env.OLX_CONTATO_EMAIL = "publico@teste.example";
	process.env.OLX_FEED_TOKEN = "token-do-feed-de-teste-com-mais-de-32-caracteres";
	process.env.SITE_URL = "https://site.teste.example";
	ambiente = await subirAmbiente();
	project.provide("baseUrl", ambiente.base);
	project.provide("jwtSecret", ambiente.jwtSecret);
	project.provide("banco", ambiente.banco);
	project.provide("uploadDir", ambiente.uploadDir);
	// Um login por perfil para todos os arquivos: o limitador de login é por IP.
	const cliente = new StackClient(ambiente.base);
	const cookies: Record<string, string> = {};
	for (const perfil of PERFIS) {
		const sessao = await cliente.login(emailTeste(perfil), SENHA_TESTE);
		if (sessao.cookie === undefined) throw new Error(`Sem cookie para ${perfil}`);
		cookies[perfil] = sessao.cookie;
	}
	project.provide("cookies", cookies);
	const inicio = Date.now();
	const seed = await seedBaseline(cliente, {
		sessions: Object.fromEntries(
			Object.entries(cookies).map(([perfil, cookie]) => [perfil, cliente.withToken(cookie)]),
		),
	});
	console.log(`Seed em ${String(Date.now() - inicio)} ms\n${summarizeSeed(seed)}`);
	project.provide("seed", seed);
	// A partir daqui só os testes contam para a cobertura de rotas (o seed já terminou).
	hitLog = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "crm-hits-")), "hits.log");
	process.env.STACK_HIT_LOG = hitLog;
}

/** Stops the stack and drops the test schema. */
export async function teardown(): Promise<void> {
	await ambiente?.encerrar();
	if (hitLog === undefined) return;
	const hits = fs.existsSync(hitLog) ? parseHits(fs.readFileSync(hitLog, "utf8")) : [];
	fs.rmSync(path.dirname(hitLog), { recursive: true, force: true });
	// Só na execução completa (`test:stack`): rodar um arquivo isolado não cobre todas as rotas.
	if (process.env.STACK_ROUTE_COVERAGE !== "1") return;
	const { ROTAS_API } = await import("../../../web/lib/rotas-api");
	const faltando = uncoveredRoutes(ROTAS_API, hits);
	if (faltando.length > 0)
		throw new Error(
			`Rotas do painel sem teste de pilha (${String(faltando.length)}):\n${faltando
				.map(([metodo, padrao]) => `  ${metodo} ${padrao.source}`)
				.join(
					"\n",
				)}\nEscreva o teste antes de acrescentar ou alterar a rota (AGENTS.md, Test-first).`,
		);
}
