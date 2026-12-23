import { capturar, entrar, expect, test } from "./apoio";

test("formulário de contrato alinhado e página de erro do site", async ({ page }) => {
	await entrar(page, "administrador");
	await page.goto("/contratos/novo");
	const imovel = page.getByRole("button", { name: /^Imóvel:/ });
	await imovel.scrollIntoViewIfNeeded();
	await capturar(page, "imovel e participantes");
	const dia = page.getByLabel("Dia de pagamento");
	await dia.evaluate((campo) => {
		campo.scrollIntoView({ block: "center" });
	});
	await capturar(page, "valores e prazos");
	await page.goto("/site/login");
	await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
	await capturar(page, "site endereco desconhecido");
});
