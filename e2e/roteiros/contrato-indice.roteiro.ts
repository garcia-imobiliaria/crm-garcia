import { capturar, entrar, test } from "./apoio";

test("aviso do índice de reajuste no contrato e na configuração padrão", async ({ page }) => {
	await entrar(page, "administrador");
	await page.goto("/contratos/novo?modalidade=locacao");
	const indice = page.getByRole("combobox", { name: /^Índice de reajuste/ });
	await indice.evaluate((campo) => {
		campo.scrollIntoView({ block: "center" });
	});
	await capturar(page, "todos");
	await indice.selectOption("Sem reajuste");
	await capturar(page, "sem reajuste");
	await indice.selectOption("IPCA");
	await capturar(page, "ipca");
	await page.goto("/contratos/configuracao");
	await capturar(page, "configuracao padrao");
});
