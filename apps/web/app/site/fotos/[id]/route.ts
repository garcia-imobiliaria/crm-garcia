import sharp from "sharp";

import { API_URL, CABECALHOS_API } from "@/lib/api-server";
import { paraJpegDoPortal } from "@/lib/foto-portal";
import { LARGURAS_FOTO } from "@/lib/foto-site";
import { MemoriaDeFotos } from "@/lib/memoria-de-fotos";

/** Resized photos kept by this server; each request still asks the API whether the photo is public. */
const reduzidas = new MemoriaDeFotos(48 * 1024 * 1024);

/** WebP quality: close to the original on a screen, at a fraction of the size. */
const QUALIDADE = 75;

/**
 * How long a photo lasts. The browser may keep it for a day, and only the browser: a property that
 * leaves the site stops being served to everybody else at once.
 *
 * @param etiqueta - ETag; a stored photo's bytes never change.
 *
 * @returns The headers.
 */
const validade = (etiqueta: string) => ({
	"Cache-Control": "private, max-age=86400",
	"ETag": etiqueta,
});

const cabecalhos = (tipo: string, etiqueta: string) => ({
	...validade(etiqueta),
	"Content-Type": tipo,
	"X-Content-Type-Options": "nosniff",
});

const semFoto = (status: number) =>
	new Response(null, { status, headers: { "Cache-Control": "no-store" } });

/**
 * Serves a showcase photo from the API, so public pages never point at the API host. With `w`,
 * the photo comes resized to that width, as WebP; without it, as it was sent. With `.jpg` after the
 * id, it comes as Grupo OLX accepts it, whatever the stored format.
 *
 * @param request - Incoming request; `w` is one of `LARGURAS_FOTO`.
 * @param context - Route context.
 * @param context.params - Route parameters; `id` is the stored photo's object id, with or without
 *   `.jpg`.
 *
 * @returns The image, 304 when the browser already has it, 400 for another width, or 404.
 */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
	const [, id, extensao] = /^([0-9a-f-]{36})(\.jpg)?$/.exec((await params).id) ?? [];
	if (!id) return semFoto(404);
	const pedida = new URL(request.url).searchParams.get("w");
	const largura = LARGURAS_FOTO.find((servida) => String(servida) === pedida);
	if (pedida !== null && !largura) return semFoto(400);

	const paraPortal = Boolean(extensao) && !largura;
	const chave =
		largura ? `${id}-${String(largura)}`
		: paraPortal ? `${id}-jpg`
		: id;
	const etiqueta = `"${chave}"`;
	const guardada = reduzidas.ler(chave);
	const noNavegador = request.headers.get("if-none-match") === etiqueta;
	try {
		// With a copy at hand, the API only confirms that the photo is still public.
		const resposta = await fetch(`${API_URL}/publico/fotos/${id}`, {
			headers: {
				...CABECALHOS_API,
				...(guardada || noNavegador ? { "If-None-Match": `"${id}"` } : {}),
			},
			cache: "no-store",
			signal: AbortSignal.timeout(15000),
		});
		if (resposta.status === 304) {
			if (noNavegador || !guardada)
				return new Response(null, { status: 304, headers: validade(etiqueta) });
			return new Response(guardada, { headers: cabecalhos("image/webp", etiqueta) });
		}
		if (!resposta.ok) return semFoto(404);
		const tipo = resposta.headers.get("content-type") ?? "image/jpeg";
		if (paraPortal) {
			const jpeg = await paraJpegDoPortal(new Uint8Array(await resposta.arrayBuffer()), tipo);
			return new Response(jpeg, { headers: cabecalhos("image/jpeg", etiqueta) });
		}
		if (!largura) return new Response(resposta.body, { headers: cabecalhos(tipo, etiqueta) });

		const reduzida = await sharp(await resposta.arrayBuffer())
			.autoOrient()
			.resize({ width: largura, withoutEnlargement: true })
			.webp({ quality: QUALIDADE })
			.toBuffer();
		const bytes = new Uint8Array(reduzida);
		reduzidas.guardar(chave, bytes);
		return new Response(bytes, { headers: cabecalhos("image/webp", etiqueta) });
	} catch {
		return semFoto(503);
	}
}
