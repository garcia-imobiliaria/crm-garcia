import assert from "node:assert/strict";

import { test } from "vitest";

import { metadadosSite, origemSite, sitemapXml, textoRobots } from "../lib/indexacao";

test("origemSite keeps only an http(s) origin, without the trailing slash", () => {
	assert.equal(origemSite("https://garciaimoveis.com.br/"), "https://garciaimoveis.com.br");
	assert.equal(origemSite(" https://garciaimoveis.com.br "), "https://garciaimoveis.com.br");
	assert.equal(origemSite(""), null);
	assert.equal(origemSite(undefined), null);
	assert.equal(origemSite("garciaimoveis"), null);
});

test("without a site origin, robots.txt blocks every crawler", () => {
	assert.equal(textoRobots(null), "User-agent: *\nDisallow: /\n");
});

test("with the site origin, robots.txt allows crawling and points at the sitemap", () => {
	assert.equal(
		textoRobots("https://garciaimoveis.com.br"),
		"User-agent: *\nAllow: /\n\nSitemap: https://garciaimoveis.com.br/sitemap.xml\n",
	);
});

test("the sitemap lists the site's pages and each published property at the origin", () => {
	const xml = sitemapXml("https://garciaimoveis.com.br", ["a1", "b2"]);
	assert.match(xml, /^<\?xml version="1.0" encoding="UTF-8"\?>\n<urlset xmlns=/);
	assert.deepEqual(
		[...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map((resultado) => resultado[1]),
		[
			"https://garciaimoveis.com.br/",
			"https://garciaimoveis.com.br/site/quem-somos",
			"https://garciaimoveis.com.br/site/privacidade",
			"https://garciaimoveis.com.br/site/imovel/a1",
			"https://garciaimoveis.com.br/site/imovel/b2",
		],
	);
});

test("pages are indexable, with a canonical base, only when the site origin is set", () => {
	assert.deepEqual(metadadosSite(null), { robots: { index: false, follow: false } });
	const producao = metadadosSite("https://garciaimoveis.com.br");
	assert.deepEqual(producao.robots, { index: true, follow: true });
	assert.equal(producao.metadataBase?.href, "https://garciaimoveis.com.br/");
});
