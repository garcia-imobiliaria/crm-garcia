import { readFileSync } from "node:fs";
import path from "node:path";

import { entrar, expect, test } from "../fixtures";

const raiz = path.resolve(import.meta.dirname, "../..");
const { version } = JSON.parse(readFileSync(path.join(raiz, "package.json"), "utf8")) as {
	version: string;
};

/**
 * Seção de `NOVIDADES.md` da versão atual, lida sem o interpretador do painel: a data do
 * cabeçalho e os itens (sem o marcador).
 *
 * @returns A data como `DD/MM/AAAA` e os itens; vazios quando a versão não tem seção.
 */
function novidadesDaVersaoAtual(): { data: string; itens: string[] } {
	const linhas = readFileSync(path.join(raiz, "NOVIDADES.md"), "utf8").split("\n");
	const prefixo = `## [${version}] - `;
	const inicio = linhas.findIndex((linha) => linha.startsWith(prefixo));
	const cabecalho = linhas[inicio];
	if (cabecalho === undefined) return { data: "", itens: [] };
	const data = cabecalho.slice(prefixo.length).split("-").reverse().join("/");
	const resto = linhas.slice(inicio + 1);
	const fim = resto.findIndex((linha) => linha.startsWith("## "));
	const itens = (fim === -1 ? resto : resto.slice(0, fim))
		.filter((linha) => linha.startsWith("- "))
		.map((linha) => linha.slice(2).trim());
	return { data, itens };
}

const { data, itens } = novidadesDaVersaoAtual();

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

test("a página lista a versão atual com data e novidades", async ({ page }) => {
	await entrar(page, "marketing");
	await page.goto("/novidades");
	await expect(page.getByRole("heading", { level: 1, name: "Novidades" })).toBeVisible();
	const secao = page.getByRole("region", { name: new RegExp(`^Versão ${version}`) });
	await expect(secao).toContainText(data);
	for (const item of itens) await expect(secao.getByText(item, { exact: true })).toBeVisible();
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
