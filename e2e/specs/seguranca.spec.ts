import { once } from "node:events";
import { createServer } from "node:http";

import { presente } from "@crm/testing";

import { entrar, expect, test } from "../fixtures";

import type { Server } from "node:http";
import type { AddressInfo } from "node:net";

/**
 * Site de outra origem que mostra uma página dentro da dele. É um servidor de verdade: a uma página
 * simulada pelo Playwright, o Chromium nega o acesso a endereços locais antes de pedir a página.
 *
 * @param endereco - Página a mostrar na moldura.
 *
 * @returns O servidor, já ouvindo numa porta livre; feche-o no fim do teste.
 */
async function abrirSiteAlheio(endereco: string): Promise<{ url: string; servidor: Server }> {
	const servidor = createServer((_pedido, resposta) => {
		resposta.setHeader("Content-Type", "text/html");
		resposta.end(`<title>Alheio</title><iframe title="moldura" src="${endereco}"></iframe>`);
	});
	servidor.listen(0, "127.0.0.1");
	await once(servidor, "listening");
	const { port } = servidor.address() as AddressInfo;
	return { url: `http://127.0.0.1:${String(port)}/`, servidor };
}

for (const { nome, caminho } of [
	{ nome: "o painel", caminho: "/login" },
	{ nome: "o site público", caminho: "/site" },
])
	test(`outro site não consegue mostrar ${nome} numa moldura`, async ({
		page,
		baseURL,
		politicaRespeitada,
	}) => {
		const nossa = `${presente(baseURL)}${caminho}`;
		const { url, servidor } = await abrirSiteAlheio(nossa);
		try {
			const pedida = page.waitForRequest(nossa);
			await page.goto(url);
			await pedida;
			await expect(page.locator("iframe")).toBeVisible();
			await expect(page.frameLocator("iframe").getByRole("heading")).toHaveCount(0);
			expect(page.frames().map((moldura) => moldura.url())).toEqual([
				url,
				"chrome-error://chromewebdata/",
			]);
			// Bloqueio provocado de propósito: conferido aqui, não reprova o fim do teste.
			await expect
				.poll(() => politicaRespeitada)
				.toEqual([expect.stringContaining("frame-ancestors")]);
			politicaRespeitada.length = 0;
		} finally {
			servidor.close();
		}
	});

test("as páginas do painel e do site levam os cabeçalhos de segurança", async ({ page }) => {
	await entrar(page, "corretor");
	const cabecalhos = async (caminho: string) => {
		const resposta = await page.request.get(caminho);
		return resposta.headers();
	};
	for (const caminho of ["/", "/login", "/contatos"])
		expect((await cabecalhos(caminho))["content-security-policy"], caminho).toMatch(
			/^default-src 'self'; .*object-src 'none'; .*frame-ancestors 'none'$/,
		);
	for (const caminho of ["/site", "/site/quem-somos", "/site/imovel/nao-existe"])
		expect((await cabecalhos(caminho))["content-security-policy"], caminho).toMatch(
			/^default-src 'self'; .*object-src 'none'; .*frame-ancestors 'self'$/,
		);
	// Arquivos e dados têm a política deles, mais fechada, e o Next não pode trocá-la.
	expect((await cabecalhos("/flags/BR.svg"))["content-security-policy"]).toContain(
		"default-src 'none'",
	);
	for (const caminho of ["/", "/site"]) {
		const recebidos = await cabecalhos(caminho);
		expect(recebidos["permissions-policy"], caminho).toContain("camera=()");
		expect(recebidos, caminho).not.toHaveProperty("content-security-policy-report-only");
	}
});

test("um recurso fora da política é bloqueado e reprova o teste", async ({
	page,
	politicaRespeitada,
}) => {
	await page.goto("/login");
	const bloqueio = page.waitForEvent("console", (mensagem) =>
		mensagem.text().includes("violates the following"),
	);
	await page.evaluate(() => {
		const imagem = document.createElement("img");
		imagem.src = "https://fora-da-politica.example/imagem.png";
		document.body.append(imagem);
	});
	await bloqueio;
	expect(politicaRespeitada).toEqual([expect.stringContaining("fora-da-politica.example")]);
	// Provocada de propósito: a conferência do fim do teste não deve reprovar este.
	politicaRespeitada.length = 0;
});
