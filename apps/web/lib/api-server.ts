import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import type { Usuario } from "@/lib/tipos";
import type { Perfil, Resposta } from "@crm/shared";

export const COOKIE_SESSAO = "crm_sessao";
export const API_URL = (process.env.API_URL || "http://localhost:3000").replace(/\/$/, "");

/** Consulta a API com a sessão do usuário; devolve null quando o recurso não existe. */
export async function buscarApi<T = Resposta<unknown>>(
	caminho: string,
	{ aceitarFiltrosInvalidos = false }: { aceitarFiltrosInvalidos?: boolean } = {},
): Promise<T | null> {
	const token = (await cookies()).get(COOKIE_SESSAO)?.value;
	if (!token) redirect("/login");
	let resposta: Response;
	try {
		resposta = await fetch(`${API_URL}/api${caminho}`, {
			headers: { Authorization: `Bearer ${token}` },
			cache: "no-store",
			signal: AbortSignal.timeout(20000),
		});
	} catch {
		throw new Error("Não foi possível conectar à API. Tente novamente em instantes.");
	}
	if (resposta.status === 401) redirect("/login");
	if (resposta.status === 404) return null;
	if (resposta.status === 400 && aceitarFiltrosInvalidos) return resposta.json();
	if (!resposta.ok)
		throw new Error("Não foi possível carregar os dados. Tente novamente em instantes.");
	return resposta.json();
}

export const obterUsuario = cache(async () => {
	const resposta = await buscarApi<Resposta<Usuario>>("/me");
	return resposta?.dados as Usuario;
});

/** Redireciona para o início quando o perfil do usuário não está entre os permitidos. */
export async function exigirPerfil(perfis: Perfil[]) {
	const usuario = await obterUsuario();
	if (!perfis.includes(usuario.perfil)) redirect("/?aviso=sem-permissao");
	return usuario;
}
