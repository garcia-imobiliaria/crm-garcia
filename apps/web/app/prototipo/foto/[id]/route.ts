/**
 * Repassa uma foto já pública do site atual, para que nenhuma foto entre no repositório.
 *
 * @param _request - Pedido (sem uso).
 * @param contexto - Contexto da rota.
 * @param contexto.params - `id` da foto.
 *
 * @returns A imagem, ou 404.
 */
export async function GET(_request: Request, contexto: { params: Promise<{ id: string }> }) {
	const { id } = await contexto.params;
	if (!/^[0-9a-f-]{36}$/.test(id)) return new Response(null, { status: 404 });
	const resposta = await fetch(`https://garciaimoveis.com.br/site/fotos/${id}`, {
		signal: AbortSignal.timeout(15000),
	});
	if (!resposta.ok) return new Response(null, { status: 404 });
	return new Response(resposta.body, {
		headers: {
			"Content-Type": resposta.headers.get("content-type") ?? "image/jpeg",
			"Cache-Control": "public, max-age=86400",
		},
	});
}
