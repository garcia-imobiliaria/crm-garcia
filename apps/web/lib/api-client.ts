"use client";

import { failureEnvelope } from "@crm/shared";

import type * as z from "zod";

import type { FailureEnvelope } from "@crm/shared";

const MENSAGEM_PADRAO = "Não foi possível concluir a operação.";
const MENSAGEM_INESPERADA = "O servidor respondeu de forma inesperada. Tente novamente.";
const MENSAGEM_TIMEOUT = "O serviço demorou a responder. Tente novamente.";
const MENSAGEM_REDE = "Não foi possível conectar. Verifique sua conexão e tente novamente.";

/** Error of a refused request, with what the API says about the fields. */
export class ErroApi extends Error {
	/** Message per form field, when the API names fields. */
	readonly campos?: Record<string, string>;

	/** The contact that already has the refused identifier, when the user may see it. */
	readonly contatoExistente?: FailureEnvelope["contato_existente"];

	/** The agreement that already occupies the property, when the user may see it. */
	readonly contratoExistente?: FailureEnvelope["contrato_existente"];

	/**
	 * @param message - Message for the person.
	 * @param falha - Failure body, when the response has one.
	 */
	constructor(message: string, falha?: FailureEnvelope) {
		super(message);
		this.campos = falha?.campos;
		this.contatoExistente = falha?.contato_existente;
		this.contratoExistente = falha?.contrato_existente;
	}
}

/**
 * Validates a response body against its contract. A mismatch is a server/contract
 * problem, so it becomes a plain message for the user and keeps the details in `cause`.
 *
 * @param schema - Contract of the success body.
 * @param json - Parsed JSON body of the response.
 *
 * @returns The validated body.
 */
function interpretar<S extends z.ZodType>(schema: S, json: unknown): z.output<S> {
	const resultado = schema.safeParse(json);
	if (!resultado.success) throw new Error(MENSAGEM_INESPERADA, { cause: resultado.error });
	return resultado.data;
}

/**
 * Message of an error body, or undefined when the body is not a failure envelope.
 *
 * @param json - Parsed JSON body of the response.
 *
 * @returns The joined validation errors or the message the API sent.
 */
function mensagemDaFalha(json: unknown): string | undefined {
	const falha = failureEnvelope.safeParse(json);
	if (!falha.success) return undefined;
	return falha.data.erros?.join(" ") || falha.data.mensagem;
}

/**
 * Field messages of an error body (validation or merge conflicts), by field name.
 *
 * @param json - Parsed JSON body of the response.
 *
 * @returns The messages by field, or undefined when the body has none.
 */
function camposDaFalha(json: unknown): Record<string, string> | undefined {
	const falha = failureEnvelope.safeParse(json);
	return falha.success ? falha.data.campos : undefined;
}

/**
 * `fetch` below `/api` whose network failure carries a message for the person.
 *
 * @param caminho - Path below `/api`, starting with `/`.
 * @param opcoes - Request options.
 *
 * @returns The response, whatever its status.
 */
async function pedir(caminho: string, opcoes: RequestInit): Promise<Response> {
	try {
		return await fetch(`/api${caminho}`, opcoes);
	} catch (erro) {
		throw new Error(MENSAGEM_REDE, { cause: erro });
	}
}

/**
 * Sends a JSON request to the API and parses the body with `schema`.
 * Throws with the API message on failure, and redirects to login when the session expired.
 *
 * @param caminho - Path below `/api`, starting with `/`.
 * @param schema - Contract of the success body; `null` is returned for 204 responses.
 * @param opcoes - Options object.
 * @param opcoes.method - HTTP method, POST by default.
 * @param opcoes.body - JSON body to send.
 *
 * @returns The parsed body, or null for 204.
 */
export async function enviarApi<S extends z.ZodType>(
	caminho: string,
	schema: S,
	{ method = "POST", body }: { method?: string; body?: unknown } = {},
): Promise<z.output<S> | null> {
	const resposta = await pedir(caminho, {
		method,
		headers: { "Content-Type": "application/json" },
		...(body !== undefined ? { body: JSON.stringify(body) } : {}),
	});
	if (resposta.status === 401) {
		// Full navigation on purpose: it also clears the router cache of the expired session.
		window.location.assign(new URL("/login", window.location.origin).href);
		throw new Error("Sua sessão expirou. Entre novamente.");
	}
	if (resposta.status === 204) return null;
	const json: unknown = await resposta.json();
	const mensagem = mensagemDaFalha(json);
	if (!resposta.ok || mensagem !== undefined)
		throw new ErroApi(mensagem ?? MENSAGEM_PADRAO, failureEnvelope.safeParse(json).data);
	return interpretar(schema, json);
}

/**
 * Sends a file as the raw request body (photo or document) and parses the answer with `schema`.
 * Throws with the API message on failure, like `enviarApi`.
 *
 * @param caminho - Path below `/api`, starting with `/`, with any query string.
 * @param schema - Contract of the success body.
 * @param arquivo - File to send; its type becomes the `Content-Type`.
 * @param method - HTTP method, POST by default.
 *
 * @returns The parsed body.
 */
export async function enviarArquivo<S extends z.ZodType>(
	caminho: string,
	schema: S,
	arquivo: File,
	method = "POST",
): Promise<z.output<S>> {
	const resposta = await pedir(caminho, {
		method,
		headers: {
			"Content-Type": arquivo.type,
			"X-File-Name": encodeURIComponent(arquivo.name),
		},
		body: arquivo,
	});
	if (resposta.status === 401) {
		window.location.assign(new URL("/login", window.location.origin).href);
		throw new Error("Sua sessão expirou. Entre novamente.");
	}
	let json: unknown;
	try {
		json = await resposta.json();
	} catch {
		throw new Error(MENSAGEM_INESPERADA);
	}
	const mensagem = mensagemDaFalha(json);
	if (!resposta.ok || mensagem !== undefined) throw new Error(mensagem ?? MENSAGEM_PADRAO);
	return interpretar(schema, json);
}

/** Result of a request whose failure is shown inline instead of thrown. */
export type ResultadoApi<T> =
	| { ok: true; dados: T }
	| { ok: false; status: number; mensagem: string; campos?: Record<string, string> };

/**
 * Sends a JSON request and returns the outcome instead of throwing, for forms that
 * show the API message next to the field. The body is validated with `schema` on success.
 * Timeouts, network failures and bodies outside the contract each get their own message.
 *
 * @param caminho - Path below `/api`, starting with `/`.
 * @param schema - Contract of the success body.
 * @param opcoes - Options object.
 * @param opcoes.method - HTTP method, POST by default.
 * @param opcoes.body - JSON body to send.
 * @param opcoes.timeoutMs - Timeout in milliseconds.
 *
 * @returns The validated body, or the message and status of the failure.
 */
export async function chamarApi<S extends z.ZodType>(
	caminho: string,
	schema: S,
	{
		method = "POST",
		body,
		timeoutMs = 20000,
	}: { method?: string; body?: unknown; timeoutMs?: number } = {},
): Promise<ResultadoApi<z.output<S>>> {
	let resposta: Response;
	let json: unknown;
	try {
		resposta = await fetch(`/api${caminho}`, {
			method,
			headers: { "Content-Type": "application/json" },
			signal: AbortSignal.timeout(timeoutMs),
			...(body !== undefined ? { body: JSON.stringify(body) } : {}),
		});
		json = await resposta.json();
	} catch (erro) {
		const expirou = erro instanceof DOMException && erro.name === "TimeoutError";
		return { ok: false, status: 0, mensagem: expirou ? MENSAGEM_TIMEOUT : MENSAGEM_REDE };
	}
	const mensagem = mensagemDaFalha(json);
	if (!resposta.ok || mensagem !== undefined)
		return {
			ok: false,
			status: resposta.status,
			mensagem: mensagem ?? MENSAGEM_PADRAO,
			campos: camposDaFalha(json),
		};
	const dados = schema.safeParse(json);
	if (!dados.success) return { ok: false, status: resposta.status, mensagem: MENSAGEM_INESPERADA };
	return { ok: true, dados: dados.data };
}
