import { API_URL, CABECALHOS_API } from "@/lib/api-server";

/**
 * Serves a showcase photo from the API, so public pages never point at the API host.
 *
 * @param _request - Incoming request (unused).
 * @param context - Route context.
 * @param context.params - Route parameters; `id` is the stored photo's object id.
 *
 * @returns The image, or 404.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
	const { id } = await params;
	if (!/^[0-9a-f-]{36}$/.test(id)) return new Response(null, { status: 404 });
	try {
		const resposta = await fetch(`${API_URL}/publico/fotos/${id}`, {
			headers: CABECALHOS_API,
			cache: "no-store",
			signal: AbortSignal.timeout(15000),
		});
		if (!resposta.ok) return new Response(null, { status: 404 });
		return new Response(resposta.body, {
			headers: {
				"Content-Type": resposta.headers.get("content-type") || "image/jpeg",
				"Cache-Control": "no-store",
				"X-Content-Type-Options": "nosniff",
			},
		});
	} catch {
		return new Response(null, { status: 503 });
	}
}
