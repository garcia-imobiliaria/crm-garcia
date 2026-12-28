import * as z from "zod";

import { recordHit } from "./route-coverage";

/** Response of a stack request: the raw body next to its text, for parsing with a contract. */
export interface StackResponse {
	status: number;
	headers: Headers;

	/** Raw parsed JSON body, or `undefined` when the body is empty or not JSON. */
	json: unknown;
	text: string;

	/** Body bytes, for downloads (photos, PDFs). */
	bytes: Uint8Array;
}

/** Nome do cookie de sessão do painel. */
export const NOME_COOKIE = "crm_sessao";

/**
 * Parses the body of a response as JSON when possible.
 *
 * @param text - Response text.
 *
 * @returns The parsed value, or undefined for an empty or non-JSON body.
 */
function parseJson(text: string): unknown {
	if (text === "") return undefined;
	try {
		return JSON.parse(text);
	} catch {
		return undefined;
	}
}

/**
 * Reads a fetch response once into status, headers, bytes, text and parsed JSON.
 *
 * @param resposta - Response of `fetch`.
 *
 * @returns The response in the shape the contract helpers take.
 */
export async function readResponse(resposta: Response): Promise<StackResponse> {
	const bytes = new Uint8Array(await resposta.arrayBuffer());
	const text = new TextDecoder().decode(bytes);
	return { status: resposta.status, headers: resposta.headers, json: parseJson(text), text, bytes };
}

/** An HTTP session against the running panel: sends `Origin` and, when logged in, the session cookie. */
export class Session {
	/**
	 * @param baseUrl - Origin of the panel, e.g. `http://localhost:41234`.
	 * @param cookie - Value of the session cookie, or undefined for an anonymous session.
	 */
	constructor(
		readonly baseUrl: string,
		readonly cookie?: string,
	) {}

	/**
	 * Sends a request with the session's cookie and origin.
	 *
	 * @param method - HTTP method.
	 * @param path - Path starting with `/`.
	 * @param init - Body, content type and extra headers.
	 * @param init.body - Request body; objects are sent as JSON.
	 * @param init.contentType - Content type for a raw body.
	 * @param init.headers - Extra headers; they override the defaults.
	 *
	 * @returns The status, headers, text and parsed JSON of the response.
	 */
	async request(
		method: string,
		path: string,
		init: { body?: unknown; contentType?: string; headers?: Record<string, string> } = {},
	): Promise<StackResponse> {
		const { body, contentType, headers } = init;
		recordHit(method, path);
		const bruto = body instanceof Uint8Array;
		const resposta = await fetch(`${this.baseUrl}${path}`, {
			method,
			redirect: "manual",
			headers: {
				Origin: this.baseUrl,
				...(body !== undefined ?
					{
						"Content-Type":
							contentType ?? (bruto ? "application/octet-stream" : "application/json"),
					}
				:	{}),
				...(this.cookie !== undefined ? { Cookie: `${NOME_COOKIE}=${this.cookie}` } : {}),
				...headers,
			},
			...(body === undefined ? {} : { body: bruto ? Buffer.from(body) : JSON.stringify(body) }),
		});
		return readResponse(resposta);
	}

	/**
	 * GET request.
	 *
	 * @param path - Path starting with `/`.
	 *
	 * @returns The response.
	 */
	get(path: string): Promise<StackResponse> {
		return this.request("GET", path);
	}

	/**
	 * POST request with a JSON body.
	 *
	 * @param path - Path starting with `/`.
	 * @param body - JSON body.
	 *
	 * @returns The response.
	 */
	post(path: string, body?: unknown): Promise<StackResponse> {
		return this.request("POST", path, { body });
	}

	/**
	 * PUT request with a JSON body.
	 *
	 * @param path - Path starting with `/`.
	 * @param body - JSON body.
	 *
	 * @returns The response.
	 */
	put(path: string, body?: unknown): Promise<StackResponse> {
		return this.request("PUT", path, { body });
	}

	/**
	 * DELETE request.
	 *
	 * @param path - Path starting with `/`.
	 * @param body - Optional JSON body.
	 *
	 * @returns The response.
	 */
	delete(path: string, body?: unknown): Promise<StackResponse> {
		return this.request("DELETE", path, { body });
	}

	/**
	 * Uploads raw bytes (a photo or a PDF).
	 *
	 * @param path - Path starting with `/`.
	 * @param bytes - File content.
	 * @param contentType - MIME type of the file.
	 * @param fileName - Optional name sent in the `X-File-Name` header, as the panel does.
	 *
	 * @returns The response.
	 */
	upload(
		path: string,
		bytes: Uint8Array,
		contentType: string,
		fileName?: string,
	): Promise<StackResponse> {
		return this.request("POST", path, {
			body: bytes,
			contentType,
			...(fileName === undefined ?
				{}
			:	{ headers: { "X-File-Name": encodeURIComponent(fileName) } }),
		});
	}
}

/** Entry point of the stack tests: creates anonymous and logged-in sessions. */
export class StackClient {
	/** Origin of the panel, without a trailing slash: the panel compares it exactly. */
	readonly baseUrl: string;

	/** @param address - Address of the panel, e.g. `http://localhost:41234`; only its origin is used. */
	constructor(address: string) {
		this.baseUrl = new URL(address).origin;
	}

	/**
	 * Session without cookie, to exercise public and unauthenticated endpoints.
	 *
	 * @returns An anonymous session.
	 */
	anonymous(): Session {
		return new Session(this.baseUrl);
	}

	/**
	 * Logs in through `/api/login` and keeps the session cookie.
	 *
	 * @param email - Account e-mail.
	 * @param password - Account password.
	 * @param address - Client address to log in from; the login limiter counts each one apart.
	 *
	 * @returns A session that sends the cookie on every request.
	 */
	async login(email: string, password: string, address?: string): Promise<Session> {
		const resposta = await this.anonymous().request("POST", "/api/login", {
			body: { email, senha: password },
			...(address === undefined ? {} : { headers: { "X-Forwarded-For": address } }),
		});
		if (resposta.status !== 200)
			throw new Error(`Login de ${email} falhou (${String(resposta.status)}): ${resposta.text}`);
		const cookie = resposta.headers
			.getSetCookie()
			.map((linha) => linha.split(";")[0] ?? "")
			.find((par) => par.startsWith(`${NOME_COOKIE}=`));
		if (cookie === undefined) throw new Error(`Login de ${email} não definiu o cookie de sessão.`);
		return new Session(this.baseUrl, cookie.slice(NOME_COOKIE.length + 1));
	}

	/**
	 * Session carrying an arbitrary token, e.g. an expired one signed with the test secret.
	 *
	 * @param token - Value of the session cookie.
	 *
	 * @returns A session that sends `token` as the cookie.
	 */
	withToken(token: string): Session {
		return new Session(this.baseUrl, token);
	}
}

/**
 * Parses a response body with a contract; a mismatch fails the test with the raw text.
 *
 * @param resposta - Response of a stack request.
 * @param schema - Contract of the expected success body.
 *
 * @returns The validated body.
 */
export function parsed<S extends z.ZodType>(resposta: StackResponse, schema: S): z.output<S> {
	const resultado = schema.safeParse(resposta.json);
	if (!resultado.success)
		throw new Error(
			`Resposta ${String(resposta.status)} fora do contrato: ${resultado.error.message}\n${resposta.text}`,
		);
	return resultado.data;
}

/**
 * Checks the status first and only then parses the body with the success contract, so an
 * unexpected error fails with its real message instead of a contract mismatch.
 *
 * @param resposta - Response of a stack request.
 * @param status - Expected HTTP status.
 * @param schema - Contract of the expected body.
 *
 * @returns The validated body.
 */
export function checked<S extends z.ZodType>(
	resposta: StackResponse,
	status: number,
	schema: S,
): z.output<S> {
	if (resposta.status !== status)
		throw new Error(
			`Esperado ${String(status)}, recebido ${String(resposta.status)}: ${resposta.text}`,
		);
	return parsed(resposta, schema);
}

const rawEnvelope = z.object({ dados: z.record(z.string(), z.unknown()) });

/**
 * The `dados` object of a response exactly as the server sent it. Use it to assert that a
 * field is absent: contract parsing strips unknown keys and would hide a leak.
 *
 * @param resposta - Response of a stack request.
 *
 * @returns Every key of `dados`, unvalidated.
 */
export function rawData(resposta: StackResponse): Record<string, unknown> {
	return rawEnvelope.parse(resposta.json).dados;
}

const rawListEnvelope = z.object({ dados: z.array(z.record(z.string(), z.unknown())) });

/**
 * The rows of a list response exactly as the server sent them, for absence and exact-shape
 * assertions that contract parsing would hide.
 *
 * @param resposta - Response of a stack request whose `dados` is an array.
 *
 * @returns Every row with all of its keys, unvalidated.
 */
export function rawItems(resposta: StackResponse): Record<string, unknown>[] {
	return rawListEnvelope.parse(resposta.json).dados;
}
