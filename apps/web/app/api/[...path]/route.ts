import type { NextRequest } from "next/server";
import { cookies } from "next/headers";
import { API_URL, COOKIE_SESSAO } from "@/lib/api-server";
import { ROTAS_API } from "@/lib/rotas-api";

export const runtime = "nodejs";
const json = (dados: Record<string, unknown>, status = 200) =>
	Response.json(dados, { status, headers: { "Cache-Control": "no-store" } });
const opcoesCookie = () => ({
	httpOnly: true,
	sameSite: "strict" as const,
	secure:
		process.env.SESSION_COOKIE_SECURE === "true" ||
		(process.env.NODE_ENV === "production" && process.env.SESSION_COOKIE_SECURE !== "false"),
	path: "/",
});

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
	if (!["login", "login/config", "esqueci-senha", "redefinir-senha"].includes(caminho) && !token)
		return json({ sucesso: false, mensagem: "Faça login para continuar." }, 401);
	let body;
	let contentType = "application/json";
	if (["POST", "PUT"].includes(request.method)) {
		const documento = request.method === "POST" && caminho.endsWith("/documentos");
		const upload = request.method === "POST" && (caminho.endsWith("/fotos") || documento);
		contentType = request.headers.get("content-type")?.toLowerCase().split(";")[0] || "";
		if (
			upload
				? !(documento ? ["application/pdf"] : ["image/jpeg", "image/png", "image/webp"]).includes(
						contentType,
					)
				: contentType !== "application/json"
		)
			return json(
				{
					sucesso: false,
					mensagem: upload
						? documento
							? "Envie PDF."
							: "Envie JPEG, PNG ou WebP."
						: "Envie JSON.",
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
				while (true) {
					const { done, value } = await leitor.read();
					if (done) break;
					tamanho += value.byteLength;
					if (tamanho > limite) {
						await leitor.cancel();
						return json({ sucesso: false, mensagem: "Requisição muito grande." }, 413);
					}
					partes.push(value);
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
		const resposta = await fetch(`${API_URL}/api/${caminho}${new URL(request.url).search}`, {
			method: request.method,
			headers: {
				...(encaminhadoPara ? { "X-Forwarded-For": encaminhadoPara } : {}),
				"Content-Type": contentType,
				"X-File-Name": request.headers.get("x-file-name") || "Documento.pdf",
				...(token && caminho !== "login" ? { Authorization: `Bearer ${token}` } : {}),
			},
			body,
			cache: "no-store",
			signal: AbortSignal.timeout(20000),
			redirect: "error",
		});
		if (resposta.status === 204)
			return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
		if (
			(caminho.startsWith("arquivos/") || caminho.startsWith("documentos/")) &&
			resposta.ok &&
			request.method === "GET"
		)
			return new Response(resposta.body, {
				status: 200,
				headers: {
					"Content-Type": resposta.headers.get("content-type") ?? "application/octet-stream",
					...(resposta.headers.get("content-disposition")
						? { "Content-Disposition": resposta.headers.get("content-disposition") as string }
						: {}),
					"Cache-Control": "no-store",
					"X-Content-Type-Options": "nosniff",
					"Content-Security-Policy": "default-src 'none'",
				},
			});
		const dados: Record<string, unknown> & { token?: string } = await resposta.json();
		if (caminho === "redefinir-senha" && resposta.ok)
			jar.set(COOKIE_SESSAO, "", { ...opcoesCookie(), maxAge: 0 });
		if (resposta.status === 401) jar.set(COOKIE_SESSAO, "", { ...opcoesCookie(), maxAge: 0 });
		if (caminho === "login" && resposta.ok && dados.token) {
			jar.set(COOKIE_SESSAO, dados.token, { ...opcoesCookie(), maxAge: 8 * 60 * 60 });
			return json({ sucesso: true, usuario: dados.usuario });
		}
		const retorno = json(dados, resposta.status);
		if (resposta.headers.has("retry-after"))
			retorno.headers.set("Retry-After", resposta.headers.get("retry-after") as string);
		return retorno;
	} catch {
		return json(
			{ sucesso: false, mensagem: "A API está indisponível. Tente novamente em instantes." },
			503,
		);
	}
}
export { encaminhar as GET, encaminhar as POST, encaminhar as PUT, encaminhar as DELETE };
