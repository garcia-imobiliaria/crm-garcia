import { API_URL, CABECALHOS_API } from "@/lib/api-server";
import { ehRobo } from "@/lib/robos";

/** An event is a few dozen bytes; anything larger is not one. */
const TAMANHO_MAXIMO = 500;

const resposta = (status: number) =>
	new Response(null, { status, headers: { "Cache-Control": "no-store" } });

/**
 * Counts a visit or a contact tap of the public site, without saying who it was. The address goes
 * to the API only for its in-memory limit.
 *
 * @param request - Incoming request; JSON, which another site cannot send without permission.
 *
 * @returns 204 when received (also for a robot, which is not counted), or the refusal's status.
 */
export async function POST(request: Request) {
	if (request.headers.get("content-type")?.split(";")[0]?.trim() !== "application/json")
		return resposta(415);
	if (ehRobo(request.headers.get("user-agent"))) return resposta(204);
	if (Number(request.headers.get("content-length")) > TAMANHO_MAXIMO) return resposta(413);
	const corpo = await request.text();
	if (corpo.length > TAMANHO_MAXIMO) return resposta(413);
	const encaminhadoPara = request.headers.get("x-forwarded-for");
	try {
		const { status } = await fetch(`${API_URL}/publico/acessos`, {
			method: "POST",
			headers: {
				...CABECALHOS_API,
				...(encaminhadoPara ? { "X-Forwarded-For": encaminhadoPara } : {}),
				"Content-Type": "application/json",
			},
			body: corpo,
			cache: "no-store",
			signal: AbortSignal.timeout(5000),
		});
		return resposta(status);
	} catch {
		return resposta(503);
	}
}
