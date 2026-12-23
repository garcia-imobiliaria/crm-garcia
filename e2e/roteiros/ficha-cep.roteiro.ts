import { capturar, entrar, expect, test } from "./apoio";

test("ficha cadastral: o CEP preenche o endereço", async ({ page }) => {
	await page.route("https://viacep.com.br/ws/58039000/json/", (rota) =>
		rota.fulfill({
			json: {
				logradouro: "Avenida de Exemplo",
				bairro: "Tambaú",
				localidade: "João Pessoa",
				uf: "PB",
			},
		}),
	);
	await entrar(page, "gerente");
	await page.goto("/cadastro");
	await page.getByRole("button", { name: "Criar link" }).click();
	const endereco = page.getByLabel("Endereço do link");
	await expect(endereco).toBeVisible();
	await page.goto(await endereco.inputValue());
	const cep = page.getByLabel("CEP");
	await cep.evaluate((campo) => {
		campo.scrollIntoView({ block: "center" });
	});
	await cep.pressSequentially("58039000");
	await page.waitForTimeout(1200);
	await capturar(page, "endereço pelo CEP");
	await page.getByLabel("Número").pressSequentially("507");
});
