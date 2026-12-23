import path from "node:path";

import { Pool } from "pg";
import { afterAll, expect, inject } from "vitest";

import { opcoesPool } from "@crm/database";
import {
	createUserResponse,
	meResponse,
	propertyCreatedResponse,
	propertyDetailResponse,
} from "@crm/shared";
import { buildProperty, buildUser, parsed, reseedFor, StackClient } from "@crm/testing";

import type { Perfil, PropertyInput } from "@crm/shared";
import type { Session } from "@crm/testing";

// Acesso dos testes `stack` à pilha iniciada por `global-stack.ts`.

// Os arquivos compartilham o banco: cada um gera dados próprios a partir do seu nome.
const arquivo = expect.getState().testPath;
if (arquivo === undefined) throw new Error("stack.ts deve ser importado por um arquivo de teste.");
reseedFor(path.basename(arquivo));

/** Origin of the running panel. */
export const baseUrl = inject("baseUrl");

/** Secret that signs session tokens, to forge expired or tampered ones. */
export const jwtSecret = inject("jwtSecret");

/** What the baseline seed created before the first test ran. */
export const seed = inject("seed");

/** Folder where the API stores uploaded photos. */
export const pastaUploads = inject("uploadDir");

/** Client for anonymous requests and ad-hoc logins. */
export const stack = new StackClient(baseUrl);

/**
 * Logged-in session of the seeded account of a profile.
 *
 * @param perfil - Account profile.
 *
 * @returns A session that sends that account's cookie.
 */
export function como(perfil: Perfil): Session {
	const cookie = inject("cookies")[perfil];
	if (cookie === undefined) throw new Error(`Sem sessão para o perfil ${perfil}.`);
	return stack.withToken(cookie);
}

/** Direct access to the stack's database, for setup and checks that the API cannot do (expiry, row counts). */
export const db = new Pool({ ...opcoesPool(process.env, inject("banco")), max: 2 });

afterAll(async () => {
	await db.end();
});

/** Object behind a row that refers to storage. */
export interface ObjetoGuardado {
	/** Object id. */
	id: string;

	/** SHA-256 the API recorded. */
	hash: string;

	/** Path of the file in the disk storage of the stack. */
	arquivo: string;
}

/**
 * Stored object a row points to, read straight from the database.
 *
 * @param tabela - Table that refers to `objetos`.
 * @param coluna - Column that identifies the row (`id`, `contato_id`).
 * @param valor - Value of that column.
 *
 * @returns The object, or `undefined` when the row or its object is gone.
 */
export async function objetoDe(
	tabela:
		| "imovel_documentos"
		| "contato_documentos"
		| "contato_fotos"
		| "contrato_documentos"
		| "cadastro_documentos",
	coluna: "id" | "contato_id",
	valor: string,
): Promise<ObjetoGuardado | undefined> {
	const { rows } = await db.query<{ id: string; hash: string; chave: string }>(
		`SELECT o.id, o.hash, o.chave FROM ${tabela} r JOIN objetos o ON o.id = r.objeto_id WHERE r.${coluna} = $1`,
		[valor],
	);
	const [objeto] = rows;
	return (
		objeto && {
			id: objeto.id,
			hash: objeto.hash,
			arquivo: path.join(pastaUploads, ...objeto.chave.split("/")),
		}
	);
}

/**
 * Whether an object row is still in the database.
 *
 * @param id - Object id.
 *
 * @returns `true` while the row exists.
 */
export async function objetoExiste(id: string): Promise<boolean> {
	return (await db.query("SELECT 1 FROM objetos WHERE id = $1", [id])).rows.length > 0;
}

/**
 * Creates a fresh account through the admin API and logs into it, so a test can change the
 * account (password, status, role) without disturbing the shared seeded sessions.
 *
 * @param perfil - Profile of the new account.
 *
 * @returns The account's credentials, id and a logged-in session.
 */
export async function novaConta(perfil: Perfil) {
	const dados = buildUser(perfil);
	const resposta = await como("administrador").post("/api/usuarios", dados);
	const { dados: criado } = parsed(resposta, createUserResponse);
	return {
		...dados,
		id: criado.id,
		sessao: await stack.login(dados.email, dados.senha),
	};
}

/**
 * Creates a property through the panel and checks the 201 against the contract.
 *
 * @param sessao - Session that creates it, or the profile of a seeded account.
 * @param extra - Fields that replace the generated ones (see `buildProperty`).
 *
 * @returns The created property as returned by the API.
 */
export async function novoImovel(sessao: Session | Perfil, extra: Partial<PropertyInput> = {}) {
	const autor = typeof sessao === "string" ? como(sessao) : sessao;
	const resposta = await autor.post("/api/imoveis", buildProperty(extra));
	if (resposta.status !== 201)
		throw new Error(`Cadastro falhou (${String(resposta.status)}): ${resposta.text}`);
	return parsed(resposta, propertyCreatedResponse).dados;
}

/**
 * Reads a property file as one profile sees it; fails unless the API answers 200.
 *
 * @param perfil - Profile of the seeded account that reads it.
 * @param id - Property id.
 *
 * @returns The property file, parsed with its contract.
 */
export async function ficha(perfil: Perfil, id: string) {
	const resposta = await como(perfil).get(`/api/imoveis/${id}`);
	if (resposta.status !== 200)
		throw new Error(`Ficha ${id} (${String(resposta.status)}): ${resposta.text}`);
	return parsed(resposta, propertyDetailResponse).dados;
}

const ids = new Map<Perfil, string>();

/**
 * Id of the seeded account of a profile, read once from `/api/me`.
 *
 * @param perfil - Account profile.
 *
 * @returns The user id.
 */
export async function idDe(perfil: Perfil): Promise<string> {
	const conhecido = ids.get(perfil);
	if (conhecido !== undefined) return conhecido;
	const { id } = parsed(await como(perfil).get("/api/me"), meResponse).dados;
	ids.set(perfil, id);
	return id;
}
