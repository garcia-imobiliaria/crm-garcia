import { readFileSync } from "node:fs";
import path from "node:path";

import { capturar, entrar, expect, test } from "./apoio";

const { version } = JSON.parse(
	readFileSync(path.resolve(import.meta.dirname, "../../package.json"), "utf8"),
) as { version: string };

// O aviso de atualização só aparece em quem ainda não viu a versão.
test.use({ novidadesVistas: false });

test("novidades: o aviso de atualização leva às Novidades e some", async ({ page }) => {
	await entrar(page, "corretor");
	const aviso = page.getByRole("status").filter({ hasText: `versão ${version}` });
	await expect(aviso).toBeVisible();
	await capturar(page, "aviso de atualização");

	await aviso.getByRole("link", { name: "Ver novidades" }).click();
	await expect(page.getByRole("heading", { level: 1, name: "Novidades" })).toBeVisible();
	await capturar(page, "página de novidades");

	await page.goto("/");
	await expect(page.getByRole("heading", { level: 1, name: "Imóveis" })).toBeVisible();
	await expect(aviso).toBeHidden();
	await capturar(page, "aviso fechado");
});
