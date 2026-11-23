import "server-only";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";

import { meResponse } from "@crm/shared";

import { cabecalhosDaApi } from "./configuracao";

import type * as z from "zod";

import type { Perfil, SessionUser } from "@crm/shared";

export const COOKIE_SESSAO = "crm_sessao";
export const API_URL = (process.env.API_URL || "http://localhost:3000").replace(/\/$/, "");

/** Headers every call to the API carries (the Vercel protection bypass, when set). */
export const CABECALHOS_API = cabecalhosDaApi(process.env);

/**
 * Reads the API with the user's session and parses the body with `schema`.
 * Returns null for 404. A body that does not match the contract throws, so
 * contract drift surfaces as an error page rather than as wrong data.
 *
 * @param caminho - Path below `/api`, starting with `/`.
 * @param schema - Contract of the success body. Pass `z.union([schema, failureEnvelope])` to accept 400 bodies too.
 * @param opcoes - Options object.
 * @param opcoes.aceitarFiltrosInvalidos - Return the 400 body instead of throwing.
 *
 * @returns The parsed body, or null when the resource does not exist.
 */
export async function buscarApi<S extends z.ZodType>(
	caminho: string,
	schema: S,
	{ aceitarFiltrosInvalidos = false }: { aceitarFiltrosInvalidos?: boolean } = {},
): Promise<z.output<S> | null> {
	const token = (await cookies()).get(COOKIE_SESSAO)?.value;
	if (!token) redirect("/login");
	let resposta: Response;
	try {
		resposta = await fetch(`${API_URL}/api${caminho}`, {
			headers: { ...CABECALHOS_API, Authorization: `Bearer ${token}` },
			cache: "no-store",
			signal: AbortSignal.timeout(20000),
		});
	} catch {
		throw new Error("Não foi possível conectar à API. Tente novamente em instantes.");
	}
	if (resposta.status === 401) redirect("/login");
	if (resposta.status === 404) return null;
	if (resposta.status === 400 && aceitarFiltrosInvalidos) {
		const falha: unknown = await resposta.json();
		return schema.parse(falha);
	}
	if (!resposta.ok)
		throw new Error("Não foi possível carregar os dados. Tente novamente em instantes.");
	const json: unknown = await resposta.json();
	return schema.parse(json);
}

/**
 * Reads a resource that always exists, such as a list or the feature catalog. Same as
 * {@link buscarApi}, but a 404 is an error (shown on the error page) instead of null.
 *
 * @param caminho - Path below `/api`, starting with `/`.
 * @param schema - Contract of the success body.
 * @param opcoes - Options passed to {@link buscarApi}.
 * @param opcoes.aceitarFiltrosInvalidos - Return the 400 body instead of throwing.
 *
 * @returns The parsed body.
 */
export async function buscarApiObrigatoria<S extends z.ZodType>(
	caminho: string,
	schema: S,
	opcoes: { aceitarFiltrosInvalidos?: boolean } = {},
): Promise<z.output<S>> {
	const resposta = await buscarApi(caminho, schema, opcoes);
	if (resposta === null)
		throw new Error("Não foi possível carregar os dados. Tente novamente em instantes.");
	return resposta;
}

/** The API could not be reached (network failure or timeout), as opposed to answering with an error. */
export class ErroConexaoApi extends Error {
	/**
	 * @param opcoes - Standard error options; `cause` keeps the original failure.
	 */
	constructor(opcoes?: ErrorOptions) {
		super("Não foi possível conectar à API.", opcoes);
		this.name = "ErroConexaoApi";
	}
}

/**
 * Reads a public API endpoint (no session) and parses the body with `schema`.
 *
 * @param caminho - Path below `/api`, starting with `/`.
 * @param schema - Contract of the success body.
 *
 * @returns The parsed body. Throws when the API is unreachable or answers with an error.
 */
export async function buscarApiPublica<S extends z.ZodType>(
	caminho: string,
	schema: S,
): Promise<z.output<S>> {
	let resposta: Response;
	try {
		resposta = await fetch(`${API_URL}/api${caminho}`, {
			headers: CABECALHOS_API,
			cache: "no-store",
			signal: AbortSignal.timeout(8000),
		});
	} catch (erro) {
		throw new ErroConexaoApi({ cause: erro });
	}
	if (!resposta.ok) throw new Error(`A API respondeu com status ${String(resposta.status)}.`);
	const json: unknown = await resposta.json();
	return schema.parse(json);
}

/** Current user from the session, or redirects to login. */
export const obterUsuario = cache(async (): Promise<SessionUser> => {
	const resposta = await buscarApi("/me", meResponse);
	if (!resposta) redirect("/login");
	return resposta.dados;
});

/**
 * Redirects to the home page when the user's role is not allowed.
 *
 * @param perfis - Roles allowed to see the page.
 *
 * @returns The authenticated user.
 */
export async function exigirPerfil(perfis: Perfil[]): Promise<SessionUser> {
	const usuario = await obterUsuario();
	if (!perfis.includes(usuario.perfil)) redirect("/?aviso=sem-permissao");
	return usuario;
}
