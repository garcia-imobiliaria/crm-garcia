import type { MetadataRoute } from "next";

/**
 * robots.txt of the CRM domain: the panel is for the agency's team, so nothing is crawled. The
 * site domain has its own (app/site/robots.txt).
 *
 * @returns Rules that block every crawler.
 */
export default function robots(): MetadataRoute.Robots {
	return { rules: { userAgent: "*", disallow: "/" } };
}
