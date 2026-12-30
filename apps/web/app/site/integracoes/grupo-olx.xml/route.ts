import { API_URL, CABECALHOS_API } from "@/lib/api-server";

const semFeed = (status: number) =>
	new Response(null, { status, headers: { "Cache-Control": "no-store" } });

/**
 * Listings feed that Grupo OLX reads about every 12 hours, on the site's domain because the API
 * has no public address. The API checks the token and decides what goes in.
 *
 * @param request - Incoming request; `token` is the secret given to the portal.
 *
 * @returns The XML, 404 without the right token, or 503 when there is nothing safe to publish.
 */
export async function GET(request: Request) {
	const token = new URL(request.url).searchParams.get("token") ?? "";
	try {
		const resposta = await fetch(
			`${API_URL}/integracoes/grupo-olx.xml?${new URLSearchParams({ token }).toString()}`,
			{ headers: CABECALHOS_API, cache: "no-store", signal: AbortSignal.timeout(30000) },
		);
		if (!resposta.ok) return semFeed(resposta.status === 404 ? 404 : 503);
		return new Response(resposta.body, {
			headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "no-store" },
		});
	} catch {
		return semFeed(503);
	}
}
