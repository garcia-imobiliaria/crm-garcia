import { entrar, expect, test } from "../fixtures";

import type { Page } from "@playwright/test";

/**
 * Luminosidade (0 a 1) do fundo da página, para saber se ela está clara ou escura.
 *
 * @param page - A página aberta.
 *
 * @returns A luminância relativa do fundo do `<body>`.
 */
async function luminosidadeDoFundo(page: Page): Promise<number> {
	const canais = await page.evaluate(() => {
		// O navegador resolve `light-dark()` e devolve a cor final em rgb().
		const cor = getComputedStyle(document.body).backgroundColor;
		return [...cor.matchAll(/[\d.]+/g)].slice(0, 3).map(([valor]) => Number(valor) / 255);
	});
	const [vermelho = 0, verde = 0, azul = 0] = canais.map((canal) =>
		canal <= 0.03928 ? canal / 12.92 : ((canal + 0.055) / 1.055) ** 2.4,
	);
	return 0.2126 * vermelho + 0.7152 * verde + 0.0722 * azul;
}

const esquemaDaPagina = (page: Page) =>
	page.evaluate(() => getComputedStyle(document.documentElement).colorScheme);

test("o tema escolhido no menu vale para o painel e continua depois de recarregar", async ({
	page,
}) => {
	await page.emulateMedia({ colorScheme: "light" });
	await entrar(page, "corretor");
	const tema = page.getByRole("group", { name: "Tema" });
	await expect(tema.getByRole("button", { name: "Sistema" })).toHaveAttribute(
		"aria-pressed",
		"true",
	);
	expect(await luminosidadeDoFundo(page)).toBeGreaterThan(0.8);

	await tema.getByRole("button", { name: "Escuro" }).click();
	await expect(tema.getByRole("button", { name: "Escuro" })).toHaveAttribute(
		"aria-pressed",
		"true",
	);
	await expect.poll(() => esquemaDaPagina(page)).toBe("dark");
	expect(await luminosidadeDoFundo(page)).toBeLessThan(0.1);

	await page.reload();
	await expect(tema.getByRole("button", { name: "Escuro" })).toHaveAttribute(
		"aria-pressed",
		"true",
	);
	expect(await esquemaDaPagina(page)).toBe("dark");

	await tema.getByRole("button", { name: "Claro" }).click();
	await expect.poll(() => luminosidadeDoFundo(page)).toBeGreaterThan(0.8);
});

test("Sistema acompanha o modo do sistema operacional enquanto a página está aberta", async ({
	page,
}) => {
	await page.emulateMedia({ colorScheme: "light" });
	await entrar(page, "corretor");
	expect(await luminosidadeDoFundo(page)).toBeGreaterThan(0.8);
	await page.emulateMedia({ colorScheme: "dark" });
	await expect.poll(() => luminosidadeDoFundo(page)).toBeLessThan(0.1);
});

test("o site público continua claro com o painel no tema escuro", async ({ page }) => {
	await entrar(page, "corretor");
	await page.getByRole("group", { name: "Tema" }).getByRole("button", { name: "Escuro" }).click();
	await expect.poll(() => esquemaDaPagina(page)).toBe("dark");
	await page.goto("/site");
	await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
	expect(await esquemaDaPagina(page)).toBe("light");
});
