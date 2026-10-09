"use client";
import type { Resposta } from "@crm/shared";

/** Envia uma requisição JSON à API; devolve null em respostas 204 e lança erro com a mensagem da API. */
export async function enviarApi<T = Resposta<unknown>>(
	caminho: string,
	{ method = "POST", body }: { method?: string; body?: unknown } = {},
): Promise<T | null> {
	const resposta = await fetch(`/api${caminho}`, {
		method,
		headers: { "Content-Type": "application/json" },
		...(body !== undefined ? { body: JSON.stringify(body) } : {}),
	});
	if (resposta.status === 401) {
		// Limpa o cache de navegação inteiro quando uma sessão expira.
		// eslint-disable-next-line @next/next/no-location-assign-relative-destination
		window.location.assign("/login");
		throw new Error("Sua sessão expirou. Entre novamente.");
	}
	if (resposta.status === 204) return null;
	const resultado: Resposta<unknown> = await resposta.json();
	if (!resposta.ok || !resultado.sucesso)
		throw new Error(
			resultado.erros?.join(" ") || resultado.mensagem || "Não foi possível concluir a operação.",
		);
	return resultado as T;
}
