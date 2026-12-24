import { contactWriteResponse } from "@crm/shared";
import { checked, cpf, phone } from "@crm/testing";

import { capturar, entrar, expect, test } from "./apoio";

/** Tempo com uma página parada na API, para o carregamento aparecer na gravação. */
const ESPERA_MS = 400;

test("cadastrar um contato: da lista à página do contato novo", async ({
	page,
	api,
	segurarNaApi,
}) => {
	const repetido = phone();
	const gerente = await api.como("gerente");
	checked(
		await gerente.post("/api/contatos", {
			nome: "Marina Exemplo de Souza",
			tipo_pessoa: "fisica",
			telefones: [{ numero: repetido, ddi: "55" }],
		}),
		201,
		contactWriteResponse,
	);

	await entrar(page, "corretor");
	await page.goto("/");

	const lista = await segurarNaApi("/api/contatos");
	const contatos = page
		.getByRole("navigation", { name: "Navegação principal" })
		.getByRole("link", { name: "Contatos" });
	// No celular o menu fica numa gaveta.
	if (!(await contatos.isVisible()))
		await page.getByRole("button", { name: /menu/i }).first().click();
	await contatos.click();
	await lista.chegou();
	await page.waitForTimeout(ESPERA_MS);
	await capturar(page, "1 carregando a lista");
	await lista.liberar();
	await expect(page.getByText(/contato\(s\) no seu acesso/)).toBeVisible();
	await capturar(page, "2 lista");

	await page.getByRole("link", { name: "+ Novo contato" }).click();
	const salvar = page.getByRole("button", { name: "Salvar contato" });
	await expect(salvar).toBeVisible();
	await capturar(page, "3 formulario");
	await salvar.click();
	await expect(page.getByRole("alert").first()).toContainText("Informe o nome completo.");
	await capturar(page, "4 falta o nome");

	const nome = page.getByRole("textbox", { name: /^Nome completo/ });
	const telefone = page.getByRole("textbox", { name: /^DDD e número/ });
	await nome.fill("Marina Exemplo");
	await page.getByRole("textbox", { name: /^E-mail/ }).fill("marina.exemplo@exemplo.com.br");
	await page.getByRole("textbox", { name: /^CPF/ }).fill(cpf());
	await capturar(page, "5 dados preenchidos");
	await telefone.fill(repetido.replace(/^\+55/, ""));
	await salvar.click();
	await expect(page.getByRole("alert").first()).toContainText("Já existe um contato");
	await capturar(page, "6 telefone repetido");

	await telefone.fill(phone().replace(/^\+55/, ""));
	await salvar.click();
	await expect(page.getByRole("heading", { level: 1, name: "Marina Exemplo" })).toBeVisible();
	await capturar(page, "7 contato salvo");
});
