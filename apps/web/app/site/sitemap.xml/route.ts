import { showcaseListResponse } from "@crm/shared";

import { origemSite, sitemapXml } from "@/lib/indexacao";
import { buscarVitrine } from "@/lib/vitrine";

/**
 * The site domain's sitemap (Caddy maps `/sitemap.xml` there to this route): the site's pages and
 * every published property, read page by page from the showcase.
 *
 * @returns The sitemap in production; 404 in every other build, which stays out of search.
 */
export async function GET() {
	const origem = origemSite(process.env.NEXT_PUBLIC_SITE_URL);
	if (!origem) return new Response("Not found", { status: 404 });
	const ids: string[] = [];
	let pagina = 1;
	let paginas = 1;
	while (pagina <= paginas) {
		const resposta = await buscarVitrine(showcaseListResponse, `?page=${String(pagina)}`);
		ids.push(...(resposta?.dados.map((imovel) => imovel.id) ?? []));
		paginas = resposta?.paginas ?? 0;
		pagina += 1;
	}
	return new Response(sitemapXml(origem, ids), {
		headers: { "Content-Type": "application/xml; charset=utf-8" },
	});
}
