"use client";
import type * as z from "zod";
import { failureEnvelope } from "@crm/shared";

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
	const resposta = await fetch(`/api${caminho}`, {
		method,
		headers: { "Content-Type": "application/json" },
		...(body !== undefined ? { body: JSON.stringify(body) } : {}),
	});
	if (resposta.status === 401) {
		window.location.href = "/login";
		throw new Error("Sua sessão expirou. Entre novamente.");
	}
	if (resposta.status === 204) return null;
	const json: unknown = await resposta.json();
	const falha = failureEnvelope.safeParse(json);
	if (!resposta.ok || falha.success) {
		const erro = falha.success ? falha.data : undefined;
		throw new Error(
			erro?.erros?.join(" ") || erro?.mensagem || "Não foi possível concluir a operação.",
		);
	}
	return schema.parse(json);
}

/** Result of a request whose failure is shown inline instead of thrown. */
export type ResultadoApi<T> =
	{ ok: true; dados: T } | { ok: false; status: number; mensagem: string };

/**
 * Sends a JSON request and returns the outcome instead of throwing, for forms that
 * show the API message next to the field. The body is validated with `schema` on success.
 *
 * @param caminho - Path below `/api`, starting with `/`.
 * @param schema - Contract of the success body.
 * @param opcoes - Options object.
 * @param opcoes.method - HTTP method, POST by default.
 * @param opcoes.body - JSON body to send.
 * @param opcoes.timeoutMs - Timeout in milliseconds.
 *
 * @returns The validated body, or the API message and status.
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
	try {
		const resposta = await fetch(`/api${caminho}`, {
			method,
			headers: { "Content-Type": "application/json" },
			signal: AbortSignal.timeout(timeoutMs),
			...(body !== undefined ? { body: JSON.stringify(body) } : {}),
		});
		const json: unknown = await resposta.json();
		const falha = failureEnvelope.safeParse(json);
		if (!resposta.ok || falha.success) {
			const erro = falha.success ? falha.data : undefined;
			return {
				ok: false,
				status: resposta.status,
				mensagem:
					erro?.erros?.join(" ") || erro?.mensagem || "Não foi possível concluir a operação.",
			};
		}
		return { ok: true, dados: schema.parse(json) };
	} catch {
		return {
			ok: false,
			status: 0,
			mensagem: "Não foi possível conectar. Verifique sua conexão e tente novamente.",
		};
	}
}
