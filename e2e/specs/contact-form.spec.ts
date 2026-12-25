import { contactWriteResponse } from "@crm/shared";
import { buildContact, checked, cpf, faker } from "@crm/testing";

import { entrar, expect, test } from "../fixtures";

import type { Page } from "@playwright/test";

import type { Api } from "../fixtures";

/**
 * Opens the new-contact form as a profile and types the name.
 *
 * @param page - Browser page.
 * @param perfil - Profile that signs in.
 *
 * @returns The typed name.
 */
async function novoContato(page: Page, perfil: "corretor" | "gerente"): Promise<string> {
	await entrar(page, perfil);
	await page.goto("/contatos/novo");
	const { nome } = buildContact({ tipo_pessoa: "fisica" });
	await page.getByRole("textbox", { name: /^Nome completo/ }).fill(nome);
	return nome;
}

/**
 * Creates a contact with a CPF through the API.
 *
 * @param api - Seeded API of the worker.
 * @param perfil - Profile that creates it.
 *
 * @returns The created contact and its CPF.
 */
async function comCpf(api: Api, perfil: "corretor" | "gerente") {
	const documento = cpf();
	const sessao = await api.como(perfil);
	const contato = checked(
		await sessao.post("/api/contatos", {
			nome: `Dono do CPF ${faker.string.alphanumeric(8)}`,
			cpf: documento,
		}),
		201,
		contactWriteResponse,
	).dados;
	return { contato, documento };
}

test("contato repetido e visível: o aviso diz quem é e abre em outra aba sem perder o formulário", async ({
	page,
	api,
}) => {
	const { contato, documento } = await comCpf(api, "corretor");
	const nome = await novoContato(page, "corretor");
	const campoCpf = page.getByRole("textbox", { name: /^CPF/ });
	await campoCpf.fill(documento);
	await page.getByRole("button", { name: "Salvar contato" }).click();
	const aviso = page.getByRole("alert").filter({ hasText: "Já existe um contato" });
	await expect(aviso).toContainText(`Já existe um contato com este CPF: ${contato.nome}.`);
	await expect(campoCpf).toHaveAttribute("aria-invalid", "true");
	const aba = page.waitForEvent("popup");
	await aviso.getByRole("link", { name: "Abrir contato em nova aba" }).click();
	const outra = await aba;
	await expect(outra.getByRole("heading", { level: 1, name: contato.nome })).toBeVisible();
	await expect(page.getByRole("textbox", { name: /^Nome completo/ })).toHaveValue(nome);
	await expect(page).toHaveURL(/\/contatos\/novo$/);
});

test("contato repetido que o corretor não vê: procurar a gestão, sem nome nem link", async ({
	page,
	api,
}) => {
	const { contato, documento } = await comCpf(api, "gerente");
	await novoContato(page, "corretor");
	await page.getByRole("textbox", { name: /^CPF/ }).fill(documento);
	await page.getByRole("button", { name: "Salvar contato" }).click();
	const aviso = page.getByRole("alert").filter({ hasText: "Já existe um contato" });
	await expect(aviso).toContainText("Já existe um contato com este CPF. Procure a gestão.");
	await expect(aviso.getByRole("link")).toHaveCount(0);
	await expect(page.getByText(contato.nome)).toHaveCount(0);
});
