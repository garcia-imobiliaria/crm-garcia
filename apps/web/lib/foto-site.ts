// Fotos da vitrine no tamanho da tela: as larguras que a rota `/site/fotos/:id` aceita e o endereço
// que o `next/image` pede para cada uma.

/** Larguras servidas, em pixels, da miniatura à tela cheia. */
export const LARGURAS_FOTO = [128, 256, 384, 640, 828, 1200, 1920] as const;

/** Início do endereço das fotos guardadas; as de outros servidores não passam pela rota. */
const PREFIXO = "/site/fotos/";

/**
 * Endereço da foto na menor largura servida que cobre a pedida (`loader` do `next/image`).
 *
 * @param pedido - O que o `next/image` informa.
 * @param pedido.src - Endereço da foto.
 * @param pedido.width - Largura pedida, em pixels.
 *
 * @returns O endereço com a largura, ou o próprio `src` quando a foto é de outro servidor.
 */
export function enderecoDaFoto({ src, width }: { src: string; width: number }): string {
	if (!src.startsWith(PREFIXO)) return src;
	const largura = LARGURAS_FOTO.find((servida) => servida >= width) ?? Math.max(...LARGURAS_FOTO);
	return `${src}?w=${String(largura)}`;
}
