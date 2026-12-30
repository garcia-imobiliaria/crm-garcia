// Sobe o painel compilado (next start) e a API sobre um banco PostgreSQL descartável,
// sem tocar nos cadastros reais. Usado pelo smoke (Vitest) e pelo e2e (Playwright).
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import net from "node:net";
import os from "node:os";
import path from "node:path";

import { criarBancoDescartavel, opcoesPool } from "@crm/database";
import pool from "@crm/domain/src/comum/pool";
import { OPCOES_SENHA } from "@crm/domain/src/usuarios/senhas";
import { PERFIS } from "@crm/shared";
import { emailTeste, SENHA_TESTE } from "@crm/testing";

import { encaminharTcp } from "./encaminhadorTcp";
import { comPortao } from "./portao";

import type { Server } from "node:http";

/** Ambiente em execução e como encerrá-lo. */
export interface Ambiente {
	/** Origem do painel, por exemplo `http://localhost:41234`. */
	base: string;
	/** Endereço da API, que o painel usa como `API_URL`. */
	apiUrl: string;
	/** Nome do banco descartável com os dados do ambiente. */
	banco: string;
	/** Segredo que assina os tokens de sessão, para forjar tokens expirados nos testes. */
	jwtSecret: string;
	/** Pasta temporária onde a API grava as fotos enviadas. */
	uploadDir: string;
	/** Saída acumulada do processo do Next, para diagnosticar falhas. */
	logs: () => string;
	/** Encerra Next e API, apaga o banco e a pasta de fotos temporária. */
	encerrar: () => Promise<void>;
}

const esperar = (milissegundos: number) =>
	new Promise((resolve) => setTimeout(resolve, milissegundos));

/**
 * Porta em que um servidor TCP está escutando.
 *
 * @param servidor - Servidor já em escuta numa porta TCP.
 * @returns O número da porta.
 */
function portaDe(servidor: net.Server): number {
	const endereco = servidor.address();
	if (endereco === null || typeof endereco === "string") throw new Error("Servidor sem porta TCP.");
	return endereco.port;
}

/**
 * Reserva e libera uma porta TCP para descobrir uma porta livre.
 *
 * @returns Uma porta livre no momento da chamada.
 */
async function portaLivre(): Promise<number> {
	const servidor = net.createServer();
	await new Promise<void>((resolve) => servidor.listen(0, "127.0.0.1", resolve));
	const porta = portaDe(servidor);
	await new Promise((resolve) => servidor.close(resolve));
	return porta;
}

/** Painel compilado (`next start`) em execução. */
export interface Painel {
	/** Origem do painel, por exemplo `http://localhost:41234`. */
	base: string;
	/** Saída acumulada do processo do Next, para diagnosticar falhas. */
	logs: () => string;
	/** Encerra o processo do Next. */
	encerrar: () => Promise<void>;
}

/**
 * Sobe o painel compilado (`next start`, que roda com NODE_ENV=production) e espera `/login`
 * responder. Falha com a saída do Next se ele encerrar ou não iniciar a tempo.
 *
 * @param env - Ambiente completo do processo a partir da origem do painel; `undefined` remove a
 *   variável.
 * @param porta - Porta fixa; sem ela, usa uma porta livre.
 * @returns O painel pronto para receber requisições.
 */
export async function subirPainel(
	env: (base: string) => Record<string, string | undefined>,
	porta?: number,
): Promise<Painel> {
	const portaWeb = porta ?? (await portaLivre());
	const base = `http://localhost:${String(portaWeb)}`;
	const pastaWeb = path.resolve(import.meta.dirname, "../../../web");
	const processo = spawn(
		process.execPath,
		[path.join(pastaWeb, "node_modules/next/dist/bin/next"), "start", "-p", String(portaWeb)],
		{
			cwd: pastaWeb,
			windowsHide: true,
			stdio: ["ignore", "pipe", "pipe"],
			env: Object.fromEntries(
				Object.entries({ ...env(base), NEXT_TELEMETRY_DISABLED: "1" }).filter(
					(par): par is [string, string] => par[1] !== undefined,
				),
			),
		},
	);
	let logs = "";
	processo.stdout.on("data", (data) => (logs += String(data)));
	processo.stderr.on("data", (data) => (logs += String(data)));
	const encerrar = async () => {
		if (processo.exitCode !== null || processo.signalCode !== null) return;
		const encerrado = new Promise((resolve) => processo.once("exit", resolve));
		processo.kill();
		await encerrado;
	};
	for (let tentativa = 0; tentativa < 60; tentativa++) {
		if (processo.exitCode !== null) throw new Error(`Next encerrou ao iniciar:\n${logs}`);
		try {
			if ((await fetch(`${base}/login`)).status === 200)
				return { base, logs: () => logs, encerrar };
		} catch {
			/* Inicializando. */
		}
		await esperar(500);
	}
	await encerrar();
	throw new Error(`Next não iniciou:\n${logs}`);
}

/**
 * Cria um banco descartável já migrado, semeia uma conta por perfil e sobe API e painel.
 * O painel precisa estar compilado (`bun run build`).
 *
 * @param portaWeb - Porta fixa do painel; sem ela, usa uma porta livre.
 * @returns O ambiente pronto para receber requisições.
 */
export async function subirAmbiente(portaWeb?: number): Promise<Ambiente> {
	const pastaFotos = fs.mkdtempSync(path.join(os.tmpdir(), "crm-web-fotos-"));
	process.env.UPLOAD_DIR = pastaFotos;
	const jwtSecret = randomBytes(48).toString("hex");
	process.env.JWT_SECRET = jwtSecret;
	// A porta do painel é escolhida antes: os links dos e-mails de recuperação apontam para ele.
	const portaPainel = portaWeb ?? (await portaLivre());
	process.env.WEB_APP_URL = `http://localhost:${String(portaPainel)}`;
	// E-mails de recuperação vão para o Mailpit do docker compose (ver `bun run db:up`). Na CI em
	// contêiner o Mailpit é outro host (CRM_SMTP_HOST), e o envio sem TLS só vale para a própria
	// máquina: uma porta local repassa a ele.
	const portaSmtp = Number(process.env.CRM_SMTP_PORT ?? "1025");
	const hostSmtp = process.env.CRM_SMTP_HOST;
	const encaminhador =
		hostSmtp ? await encaminharTcp({ host: hostSmtp, port: portaSmtp }) : undefined;
	process.env.SMTP_HOST = "127.0.0.1";
	process.env.SMTP_PORT = String(encaminhador?.porta ?? portaSmtp);
	process.env.SMTP_USER = "test";
	process.env.SMTP_PASS = "test";
	process.env.SMTP_FROM = "no-reply@teste.example";
	process.env.SMTP_INSECURE_LOCAL = "true";
	process.env.LOGIN_TERMOS_URL = "https://teste.example/termos";
	process.env.LOGIN_PRIVACIDADE_URL = "https://teste.example/privacidade";
	process.env.LOGIN_LEGAL_REVISAO = "teste-1";
	// Contato público e endereço das fotos no feed do Grupo OLX, lidos pela API a cada conferência.
	process.env.OLX_CONTATO_NOME = "Contato público de teste";
	process.env.OLX_CONTATO_EMAIL = "publico@teste.example";
	process.env.SITE_URL = "https://site.teste.example";
	// Sem provedores externos: chaves do .env local fariam os testes chamarem a rede do Google.
	delete process.env.GOOGLE_GEOCODING_API_KEY;
	delete process.env.GOOGLE_PLACES_API_KEY;
	// Como em produção: o painel é o único salto à frente da API e repassa X-Forwarded-For.
	process.env.TRUST_PROXY = "1";
	// PDFs de contrato sem LibreOffice instalado; defina LIBREOFFICE_BIN para usar o real.
	process.env.LIBREOFFICE_BIN ??= path.resolve(import.meta.dirname, "soffice-falso.sh");
	// A API lê TRUST_PROXY ao ser importada.
	const { default: app } = await import("../../src/app");
	const banco = await criarBancoDescartavel(process.env);
	// O pool da API ainda não abriu conexões: passa a apontar para o banco descartável.
	Object.assign(pool.options, opcoesPool(process.env, banco.nome));
	let api: Server | undefined;
	let painel: Painel | undefined;

	const encerrar = async () => {
		await painel?.encerrar();
		const servidorApi = api;
		if (servidorApi) await new Promise((resolve) => servidorApi.close(resolve));
		await pool.end();
		await encaminhador?.fechar();
		try {
			await banco.apagar();
		} finally {
			// A verificação precisa abortar antes de apagar algo fora da pasta temporária.
			if (
				path.dirname(pastaFotos) === path.resolve(os.tmpdir()) &&
				path.basename(pastaFotos).startsWith("crm-web-fotos-")
			)
				fs.rmSync(pastaFotos, { recursive: true, force: true });
		}
	};

	try {
		const atual = await pool.query<{ banco: string }>("SELECT current_database() AS banco");
		assert.equal(atual.rows[0]?.banco, banco.nome);
		const hash = await Bun.password.hash(SENHA_TESTE, OPCOES_SENHA);
		for (const perfil of PERFIS)
			await pool.query(
				"INSERT INTO usuarios (nome, email, senha_hash, perfil) VALUES ($1, $2, $3, $4)",
				[perfil, emailTeste(perfil), hash, perfil],
			);
		const ouvindo = http.createServer(comPortao(app)).listen(0, "127.0.0.1");
		api = ouvindo;
		await new Promise((resolve) => ouvindo.once("listening", resolve));
		const apiUrl = `http://127.0.0.1:${String(portaDe(ouvindo))}`;
		const iniciado = await subirPainel(
			(base) => ({
				...process.env,
				API_URL: apiUrl,
				APP_ORIGIN: base,
				// Ambiente de teste por HTTP; o cookie Secure de produção tem teste próprio (smoke).
				SESSION_COOKIE_SECURE: "false",
			}),
			portaPainel,
		);
		painel = iniciado;
		return {
			base: iniciado.base,
			apiUrl,
			banco: banco.nome,
			jwtSecret,
			uploadDir: pastaFotos,
			logs: iniciado.logs,
			encerrar,
		};
	} catch (erro) {
		await encerrar();
		throw erro;
	}
}
