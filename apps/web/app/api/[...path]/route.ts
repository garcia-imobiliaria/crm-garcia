import { cookies } from "next/headers";
import * as z from "zod";

import {
	AGREEMENT_DOCUMENT_TYPES,
	CONTACT_DOCUMENT_TYPES,
	CONTACT_PHOTO_TYPES,
	REGISTRATION_DOCUMENT_FORMATS,
} from "@crm/shared";

import { API_URL, CABECALHOS_API, COOKIE_SESSAO } from "@/lib/api-server";
import { arquivoBinario, fichaPublica, pdfDeContrato, ROTAS_API } from "@/lib/rotas-api";

import type { NextRequest } from "next/server";

export const runtime = "nodejs";

/** Login body from the API: the session token goes to the cookie, never to the browser. */
const sessaoCriada = z.object({ token: z.string().min(1), usuario: z.unknown() });
const json = (dados: unknown, status = 200) =>
	Response.json(dados, { status, headers: { "Cache-Control": "no-store" } });
const opcoesCookie = () => ({
	httpOnly: true,
	sameSite: "strict" as const,
	secure:
		process.env.SESSION_COOKIE_SECURE === "true" ||
		(process.env.NODE_ENV === "production" && process.env.SESSION_COOKIE_SECURE !== "false"),
	path: "/",
});

/**
 * Forwards a panel request to the API: checks the route, origin, session and body size, and keeps the session token in an httpOnly cookie.
 *
 * @param request - Incoming request.
 * @param context - Route context.
 * @param context.params - Path segments after `/api`.
 *
 * @returns The API's answer, or the proxy's own error.
 */
async function encaminhar(
	request: NextRequest,
	{ params }: { params: Promise<{ path: string[] }> },
) {
	const { path } = await params;
	const caminho = path.join("/");
	if (!ROTAS_API.some(([metodo, regex]) => metodo === request.method && regex.test(caminho)))
		return json({ sucesso: false, mensagem: "Rota não encontrada." }, 404);
	if (request.method !== "GET") {
		const origem = process.env.APP_ORIGIN || new URL(request.url).origin;
		if (request.headers.get("origin") !== origem)
			return json({ sucesso: false, mensagem: "Origem da requisição inválida." }, 403);
	}
	const jar = await cookies();
	if (caminho === "logout") {
		jar.set(COOKIE_SESSAO, "", { ...opcoesCookie(), maxAge: 0 });
		return json({ sucesso: true });
	}
	const token = jar.get(COOKIE_SESSAO)?.value;
	// A ficha pública abre com o link, sem sessão; a API a atende fora de `/api`, sem o cookie.
	const publico = fichaPublica(caminho);
	if (
		!["login", "login/config", "esqueci-senha", "redefinir-senha"].includes(caminho) &&
		!publico &&
		!token
	)
		return json({ sucesso: false, mensagem: "Faça login para continuar." }, 401);
	let body;
	let contentType = "application/json";
	if (
		["POST", "PUT"].includes(request.method) ||
		(request.method === "DELETE" && caminho.startsWith("mapeamento/"))
	) {
		const documentoPublico = publico && caminho.includes("/documentos/");
		const documento =
			request.method === "POST" && (caminho.endsWith("/documentos") || documentoPublico);
		const upload =
			(request.method === "PUT" && caminho.endsWith("/foto")) ||
			(request.method === "POST" && (caminho.endsWith("/fotos") || documento));
		contentType = request.headers.get("content-type")?.toLowerCase().split(";")[0] || "";
		// Documentos de contatos aceitam também imagens (RG, comprovantes fotografados).
		const formatos: readonly string[] =
			documento ?
				documentoPublico ? REGISTRATION_DOCUMENT_FORMATS
				: caminho.startsWith("contratos/") ? AGREEMENT_DOCUMENT_TYPES
				: caminho.startsWith("contatos/") ? CONTACT_DOCUMENT_TYPES
				: ["application/pdf"]
			:	CONTACT_PHOTO_TYPES;
		if (upload ? !formatos.includes(contentType) : contentType !== "application/json")
			return json(
				{
					sucesso: false,
					mensagem: upload ? "Formato de arquivo não permitido." : "Envie JSON.",
				},
				415,
			);
		const limite = (upload ? 10 : 1) * 1024 * 1024;
		if (Number(request.headers.get("content-length")) > limite)
			return json({ sucesso: false, mensagem: "Requisição muito grande." }, 413);
		// Limita durante a leitura, inclusive quando não há Content-Length.
		const partes: Uint8Array[] = [];
		let tamanho = 0;
		if (request.body) {
			const leitor = request.body.getReader();
			try {
				for (let parte = await leitor.read(); !parte.done; parte = await leitor.read()) {
					tamanho += parte.value.byteLength;
					if (tamanho > limite) {
						await leitor.cancel();
						return json({ sucesso: false, mensagem: "Requisição muito grande." }, 413);
					}
					partes.push(parte.value);
				}
			} catch {
				return json({ sucesso: false, mensagem: "Envio interrompido. Tente novamente." }, 400);
			} finally {
				leitor.releaseLock();
			}
		}
		body = Buffer.concat(partes, tamanho);
	}
	// Endereço do cliente para o limite de login da API: o X-Forwarded-For que o Caddy grava (ou,
	// sem proxy à frente, o endereço da conexão, que o Next preenche). A API só confia nele vindo
	// deste painel (TRUST_PROXY).
	const encaminhadoPara = request.headers.get("x-forwarded-for");
	try {
		const resposta = await fetch(
			`${API_URL}${publico ? "" : "/api"}/${caminho}${new URL(request.url).search}`,
			{
				method: request.method,
				headers: {
					...CABECALHOS_API,
					...(encaminhadoPara ? { "X-Forwarded-For": encaminhadoPara } : {}),
					"Content-Type": contentType,
					"X-File-Name": request.headers.get("x-file-name") || "Documento.pdf",
					...(token && caminho !== "login" && !publico ? { Authorization: `Bearer ${token}` } : {}),
				},
				body,
				cache: "no-store",
				// A primeira conversão em PDF pelo LibreOffice leva mais que uma consulta comum.
				signal: AbortSignal.timeout(
					pdfDeContrato(caminho, new URL(request.url).searchParams.get("formato")) ? 180000 : 20000,
				),
				redirect: "error",
			},
		);
		if (resposta.status === 204)
			return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
		if (arquivoBinario(caminho) && resposta.ok && request.method === "GET") {
			const disposicao = resposta.headers.get("content-disposition");
			return new Response(resposta.body, {
				status: 200,
				headers: {
					"Content-Type": resposta.headers.get("content-type") ?? "application/octet-stream",
					...(disposicao ? { "Content-Disposition": disposicao } : {}),
					// Fotos guardadas nunca mudam: a API diz por quanto tempo o navegador as guarda.
					// Documentos não ficam em cache.
					"Cache-Control":
						(caminho.startsWith("fotos/") && resposta.headers.get("cache-control")) || "no-store",
					"X-Content-Type-Options": "nosniff",
					"Content-Security-Policy": "default-src 'none'; sandbox",
				},
			});
		}
		const dados: unknown = await resposta.json();
		if (caminho === "redefinir-senha" && resposta.ok)
			jar.set(COOKIE_SESSAO, "", { ...opcoesCookie(), maxAge: 0 });
		if (resposta.status === 401) jar.set(COOKIE_SESSAO, "", { ...opcoesCookie(), maxAge: 0 });
		const sessao = caminho === "login" && resposta.ok ? sessaoCriada.safeParse(dados) : undefined;
		if (sessao?.success) {
			jar.set(COOKIE_SESSAO, sessao.data.token, { ...opcoesCookie(), maxAge: 8 * 60 * 60 });
			return json({ sucesso: true, usuario: sessao.data.usuario });
		}
		const retorno = json(dados, resposta.status);
		const novaTentativa = resposta.headers.get("retry-after");
		if (novaTentativa !== null) retorno.headers.set("Retry-After", novaTentativa);
		return retorno;
	} catch {
		return json(
			{ sucesso: false, mensagem: "A API está indisponível. Tente novamente em instantes." },
			503,
		);
	}
}
export { encaminhar as GET, encaminhar as POST, encaminhar as PUT, encaminhar as DELETE };
