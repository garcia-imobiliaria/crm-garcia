// Search-engine indexing of the public site. Only the production build knows the site's origin
// (NEXT_PUBLIC_SITE_URL, from SITE_ORIGEM in deploy.yml); every other build stays out of search.

/** Site pages besides the properties, as served on the site domain. */
const PAGINAS = ["/", "/site/quem-somos", "/site/privacidade"];

/**
 * The public site's origin, when the build has a valid one.
 *
 * @param valor - Configured URL, such as `process.env.NEXT_PUBLIC_SITE_URL`.
 *
 * @returns The origin without a trailing slash, or null when it is empty or not an http(s) URL.
 */
export function origemSite(valor: string | undefined): string | null {
	const texto = valor?.trim() ?? "";
	if (!/^https?:\/\/[^/]+/.test(texto)) return null;
	return texto.replace(/\/+$/, "");
}

/**
 * The site's robots.txt.
 *
 * @param origem - Site origin, or null outside production.
 *
 * @returns Allows crawling and names the sitemap in production; blocks everything otherwise.
 */
export function textoRobots(origem: string | null): string {
	if (!origem) return "User-agent: *\nDisallow: /\n";
	return `User-agent: *\nAllow: /\n\nSitemap: ${origem}/sitemap.xml\n`;
}

/**
 * The site's sitemap: its fixed pages and every published property.
 *
 * @param origem - Site origin.
 * @param imoveis - Ids of the published properties.
 *
 * @returns The sitemap XML.
 */
export function sitemapXml(origem: string, imoveis: readonly string[]): string {
	const enderecos = [...PAGINAS, ...imoveis.map((id) => `/site/imovel/${encodeURIComponent(id)}`)];
	const entradas = enderecos.map((caminho) => `\t<url><loc>${origem}${caminho}</loc></url>`);
	return [
		'<?xml version="1.0" encoding="UTF-8"?>',
		'<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
		...entradas,
		"</urlset>",
		"",
	].join("\n");
}

/**
 * Indexing metadata shared by the site's pages.
 *
 * @param origem - Site origin, or null outside production.
 *
 * @returns `robots`, plus `metadataBase` for canonical and Open Graph URLs in production.
 */
export function metadadosSite(origem: string | null): {
	robots: { index: boolean; follow: boolean };
	metadataBase?: URL;
} {
	if (!origem) return { robots: { index: false, follow: false } };
	return { robots: { index: true, follow: true }, metadataBase: new URL(`${origem}/`) };
}
