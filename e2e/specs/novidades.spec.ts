import { readFileSync } from "node:fs";
import path from "node:path";

import { PERFIS } from "@crm/shared";

import { entrar, expect, test } from "../fixtures";

import type { Locator, Page } from "@playwright/test";

const raiz = path.resolve(import.meta.dirname, "../..");
const { version } = JSON.parse(readFileSync(path.join(raiz, "package.json"), "utf8")) as {
	version: string;
};

/** Uma versão de `NOVIDADES.md`, lida sem o interpretador do painel. */
interface Versao {
	versao: string;
	data: string;
	/** Linhas da versão como o arquivo as escreve (sem o marcador), sem repetição. */
	linhas: string[];
	painel: Set<string>;
	site: Set<string>;
}

/**
 * Versões datadas de `NOVIDADES.md`, com as linhas de cada grupo.
 *
 * @returns As versões, da mais nova para a mais antiga; a data como `DD/MM/AAAA`.
 */
function versoesDoArquivo(): Versao[] {
	const arquivo = readFileSync(path.join(raiz, "NOVIDADES.md"), "utf8");
	return arquivo
		.split("\n## ")
		.slice(1)
		.flatMap((secao) => {
			const [cabecalho = "", ...resto] = secao.split("\n");
			const [, versao, data] = /^\[(.+)\] - (.+)$/.exec(cabecalho) ?? [];
			if (versao === undefined || data === undefined) return [];
			const painel = new Set<string>();
			const site = new Set<string>();
			const linhas = new Set<string>();
			let grupo = painel;
			for (const linha of resto) {
				if (linha === "### Painel") grupo = painel;
				if (linha === "### Site") grupo = site;
				if (!linha.startsWith("- ")) continue;
				grupo.add(linha.slice(2).trim());
				linhas.add(linha.slice(2).trim());
			}
			return [
				{ versao, data: data.split("-").reverse().join("/"), linhas: [...linhas], painel, site },
			];
		});
}

/**
 * Uma linha do arquivo como a tela a mostra: sem as marcas de código, negrito e link.
 *
 * @param linha - Linha do arquivo.
 *
 * @returns O texto visível.
 */
function visivel(linha: string): string {
	return linha.replaceAll(/\*\*|`/g, "").replaceAll(/\[([^\]]+)\]\(\/[^)]*\)/g, "$1");
}

/**
 * Os itens de uma versão na visão Tudo: cada linha uma vez, seguida das etiquetas das áreas.
 *
 * @param versao - Versão lida do arquivo.
 *
 * @returns O texto de cada item, em ordem.
 */
function itensComEtiquetas(versao: Versao): string[] {
	return versao.linhas.map((linha) => {
		const etiquetas = [
			versao.painel.has(linha) ? " Painel" : "",
			versao.site.has(linha) ? " Site" : "",
		];
		return `${visivel(linha)}${etiquetas.join("")}`;
	});
}

/**
 * As linhas de uma área em todas as versões, como a visão filtrada as mostra.
 *
 * @param area - Grupo do arquivo.
 *
 * @returns O texto de cada item, em ordem.
 */
function linhasDaArea(area: "painel" | "site"): string[] {
	return versoes.flatMap((item) =>
		item.linhas.filter((linha) => item[area].has(linha)).map((linha) => visivel(linha)),
	);
}

const versoes = versoesDoArquivo();
const atual = versoes.find((item) => item.versao === version);
const data = atual?.data ?? "";
const itens = atual?.linhas ?? [];
const comSite = versoes.filter((item) => item.site.size > 0);

/**
 * O bloco de uma versão.
 *
 * @param page - Página do teste.
 * @param versao - Número da versão.
 *
 * @returns O grupo com o nome "Versão <número> <data>".
 */
function bloco(page: Page, versao: string): Locator {
	return page.getByRole("group", {
		name: new RegExp(`^Versão ${versao.replaceAll(".", "\\.")} `),
	});
}

/**
 * Um link do filtro por área.
 *
 * @param page - Página do teste.
 * @param nome - "Tudo", "Painel" ou "Site".
 *
 * @returns O link.
 */
function filtro(page: Page, nome: string): Locator {
	return page
		.getByRole("navigation", { name: "Filtrar por área" })
		.getByRole("link", { name: nome, exact: true });
}

test("o menu mostra a versão e leva às Novidades, para qualquer perfil", async ({ page }) => {
	await entrar(page, "corretor");
	const link = page.getByRole("link", { name: `v${version}` });
	await expect(link).toBeVisible();
	await expect(link).toHaveAttribute("href", "/novidades");
	await link.click();
	await expect(page.getByRole("heading", { level: 1, name: "Novidades" })).toBeVisible();
	await expect(link).toHaveAttribute("aria-current", "page");
	await expect(page.getByText("Ambiente local")).toHaveCount(0);
});

test("a versão aparece junto à marca também no celular", async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await entrar(page, "corretor");
	await expect(page.getByRole("link", { name: `v${version}` })).toBeVisible();
});

for (const perfil of PERFIS) {
	test(`a página lista a versão atual com data e novidades para ${perfil}`, async ({ page }) => {
		await entrar(page, perfil);
		await page.goto("/novidades");
		await expect(page.getByRole("heading", { level: 1, name: "Novidades" })).toBeVisible();
		const secao = bloco(page, version);
		await expect(secao).toHaveJSProperty("open", true);
		await expect(secao.getByRole("heading", { level: 2 })).toContainText(data);
		await expect(secao.getByRole("listitem")).toHaveText(atual ? itensComEtiquetas(atual) : []);
		await expect(filtro(page, "Tudo")).toHaveAttribute("aria-current", "page");
	});
}

test("só a versão mais nova começa aberta, e cada uma abre e fecha pelo título", async ({
	page,
}) => {
	await entrar(page, "corretor");
	await page.goto("/novidades");
	await expect(page.getByRole("main").getByRole("group")).toHaveCount(versoes.length);
	await expect(page.locator("main details[open]")).toHaveCount(1);
	const antiga = bloco(page, "0.2.5");
	await expect(antiga.getByRole("listitem")).toHaveCount(0);
	await antiga.getByRole("heading", { level: 2 }).click();
	await expect(antiga).toHaveJSProperty("open", true);
	await expect(antiga.getByRole("listitem")).toHaveText([
		"A versão do CRM aparece no menu lateral, com a página Novidades. Painel",
	]);
	await expect(antiga.locator("strong")).toHaveText("Novidades");
	await antiga.getByRole("heading", { level: 2 }).click();
	await expect(antiga).toHaveJSProperty("open", false);
});

test("o filtro Site mostra só as linhas do site, e o endereço guarda a escolha", async ({
	page,
}) => {
	await entrar(page, "marketing");
	await page.goto("/novidades?area=site");
	await expect(filtro(page, "Site")).toHaveAttribute("aria-current", "page");
	await expect(page.getByRole("main").getByRole("group")).toHaveCount(comSite.length);
	await expect(page.locator("main li")).toHaveText(linhasDaArea("site"));
	await expect(bloco(page, comSite[0]?.versao ?? "")).toHaveJSProperty("open", true);
	await expect(page.locator("main details[open]")).toHaveCount(1);

	await filtro(page, "Painel").click();
	await expect(page).toHaveURL(/\/novidades\?area=painel$/);
	await expect(page.locator("main li")).toHaveText(linhasDaArea("painel"));
	await filtro(page, "Tudo").click();
	await expect(page).toHaveURL(/\/novidades$/);
	await expect(page.getByRole("main").getByRole("group")).toHaveCount(versoes.length);
});

test("uma área desconhecida no endereço mostra Tudo", async ({ page }) => {
	await entrar(page, "corretor");
	await page.goto("/novidades?area=outra");
	await expect(filtro(page, "Tudo")).toHaveAttribute("aria-current", "page");
	await expect(page.getByRole("main").getByRole("group")).toHaveCount(versoes.length);
});

test("o endereço com a versão a abre, ao carregar e quando muda", async ({ page }) => {
	await entrar(page, "corretor");
	await page.goto("/novidades#0.2.5");
	await expect(bloco(page, "0.2.5")).toHaveJSProperty("open", true);
	await expect(bloco(page, "0.2.5")).toBeInViewport();
	await expect(bloco(page, "0.2.4")).toHaveJSProperty("open", false);
	await page.evaluate(() => {
		window.location.hash = "0.2.4";
	});
	await expect(bloco(page, "0.2.4")).toHaveJSProperty("open", true);
});

test("uma versão escondida pelo filtro aparece em Tudo, sem perder o endereço", async ({
	page,
}) => {
	await entrar(page, "gerente");
	await page.goto("/novidades?area=site#0.2.5");
	await expect(page).toHaveURL(/\/novidades#0\.2\.5$/);
	await expect(filtro(page, "Tudo")).toHaveAttribute("aria-current", "page");
	await expect(bloco(page, "0.2.5")).toHaveJSProperty("open", true);
});

test("no celular o filtro tem alvos de pelo menos 44 px", async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await entrar(page, "corretor");
	await page.goto("/novidades");
	for (const nome of ["Tudo", "Painel", "Site"]) {
		const caixa = await filtro(page, nome).boundingBox();
		expect(caixa?.height).toBeGreaterThanOrEqual(44);
	}
});

test.describe("aviso de atualização", () => {
	test.use({ novidadesVistas: false });

	test("aparece na primeira visita, fecha e não volta depois de recarregar", async ({ page }) => {
		await entrar(page, "corretor");
		await expect(page.getByRole("heading", { level: 1, name: "Imóveis" })).toBeVisible();
		if (itens.length === 0) {
			// Uma versão sem novidades não avisa ninguém.
			await expect(page.getByText("O CRM foi atualizado")).toBeHidden();
			return;
		}
		const aviso = page.getByRole("status").filter({ hasText: `versão ${version}` });
		await expect(aviso).toContainText(`O CRM foi atualizado para a versão ${version}.`);
		await expect(aviso.getByRole("link", { name: "Ver novidades" })).toHaveAttribute(
			"href",
			"/novidades",
		);
		await aviso.getByRole("button", { name: "Fechar aviso" }).click();
		await expect(page.getByRole("button", { name: "Fechar aviso" })).toBeHidden();
		await page.reload();
		await expect(page.getByRole("heading", { level: 1, name: "Imóveis" })).toBeVisible();
		await expect(page.getByText("O CRM foi atualizado")).toBeHidden();
	});

	test("abrir as Novidades conta como ter visto o aviso", async ({ page }) => {
		await entrar(page, "gerente");
		if (itens.length === 0) {
			// Sem novidades não há aviso; a página continua no menu.
			await expect(page.getByRole("heading", { level: 1, name: "Imóveis" })).toBeVisible();
			await expect(page.getByRole("link", { name: "Ver novidades" })).toBeHidden();
			return;
		}
		await page.getByRole("link", { name: "Ver novidades" }).click();
		await expect(page.getByRole("heading", { level: 1, name: "Novidades" })).toBeVisible();
		await expect(page.getByText("O CRM foi atualizado")).toBeHidden();
		await page.goto("/");
		await expect(page.getByRole("heading", { level: 1, name: "Imóveis" })).toBeVisible();
		await expect(page.getByText("O CRM foi atualizado")).toBeHidden();
	});
});
