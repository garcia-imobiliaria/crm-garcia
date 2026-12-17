import { origemSite, textoRobots } from "@/lib/indexacao";

/**
 * The site domain's robots.txt (Caddy maps `/robots.txt` there to this route).
 *
 * @returns Crawling allowed with the sitemap in production; blocked in every other build.
 */
export function GET() {
	return new Response(textoRobots(origemSite(process.env.NEXT_PUBLIC_SITE_URL)), {
		headers: { "Content-Type": "text/plain; charset=utf-8" },
	});
}
