import { propertyCreatedResponse } from "@crm/shared";
import { buildContact, buildProperty, checked, cpf, presente } from "@crm/testing";
import { entrar, expect, test } from "../fixtures";

test("gerente cadastra, edita, registra atividade, vincula a um imóvel e encontra o contato @smoke", async ({
	page,
	api,
}) => {
	const contato = buildContact({ tipo_pessoa: "fisica" });
	const gerente = await api.como("gerente");
	const imovel = checked(
		await gerente.post("/api/imoveis", buildProperty({ tipo_imovel: "casa", finalidade: "venda" })),
		201,
		propertyCreatedResponse,
	).dados;
	const titulo = presente(imovel.titulo ?? undefined, "título");

	await entrar(page, "gerente");
	await page.goto("/contatos/novo");
	await page.getByLabel("Nome", { exact: true }).fill(contato.nome);
	await page.getByLabel("Telefone").fill(contato.telefone ?? "");
	await page.getByLabel("E-mail").fill(contato.email ?? "");
	await page.getByLabel("CPF").fill(cpf());
	await page.getByRole("checkbox", { name: "Proprietário" }).check();
	await page.getByRole("button", { name: "Salvar contato" }).click();
	await expect(page).toHaveURL(/\/contatos\/[0-9a-f-]{36}$/);
	await expect(page.getByRole("heading", { level: 1, name: contato.nome })).toBeVisible();

	// Edição.
	const novoNome = `${contato.nome} Revisado`;
	await page.getByRole("button", { name: "Editar contato" }).click();
	await page.getByLabel("Nome", { exact: true }).fill(novoNome);
	await page.getByRole("button", { name: "Salvar contato" }).click();
	await expect(page.getByRole("heading", { level: 1, name: novoNome })).toBeVisible();

	// Histórico.
	const nota = `Ligação de acompanhamento ${novoNome.slice(0, 12)}`;
	await page.getByRole("textbox", { name: "Registrar atividade" }).fill(nota);
	await page.getByRole("button", { name: "Adicionar ao histórico" }).click();
	await expect(page.getByText(nota)).toBeVisible();

	// Vínculo com um imóvel.
	await page.getByText("Vincular a um imóvel").click();
	await page
		.getByLabel("Imóvel")
		.selectOption({ label: `${titulo} · ${imovel.codigo_referencia ?? ""}` });
	await page.getByLabel("Vínculo").selectOption("inquilino");
	await page.getByRole("button", { name: "Adicionar vínculo" }).click();
	await expect(page.getByRole("heading", { level: 2, name: "Imóveis vinculados" })).toBeVisible();
	await expect(page.getByText(titulo, { exact: true })).toBeVisible();

	// Busca na lista.
	await page.goto("/contatos");
	await page.getByRole("searchbox", { name: "Buscar contato" }).fill(novoNome);
	await page.getByRole("button", { name: "Filtrar" }).click();
	await expect(page.getByRole("heading", { level: 2, name: novoNome })).toBeVisible();
});

test("corretor não vê contatos de outros usuários", async ({ page, api }) => {
	const contato = buildContact();
	const gerente = await api.como("gerente");
	const criado = await gerente.post("/api/contatos", contato);
	expect(criado.status).toBe(201);
	await entrar(page, "corretor");
	await page.goto("/contatos");
	await page.getByRole("searchbox", { name: "Buscar contato" }).fill(contato.nome);
	await page.getByRole("button", { name: "Filtrar" }).click();
	await expect(page.getByText("0 contato(s) no seu acesso.")).toBeVisible();
});
