import { contactWriteResponse } from "@crm/shared";
import { checked, cpf, phone, png } from "@crm/testing";

import { capturar, entrar, expect, test } from "./apoio";

/** Tempo para a tela reagir antes da captura, também quando o comportamento muda. */
const ESPERA_MS = 150;

test("cadastro de contato: foto grande, documentos, repetido e dados falsos", async ({
	page,
	api,
}) => {
	const documento = cpf();
	const corretor = await api.como("corretor");
	checked(
		await corretor.post("/api/contatos", { nome: "Marina Exemplo de Souza", cpf: documento }),
		201,
		contactWriteResponse,
	);

	await entrar(page, "corretor");
	await page.goto("/contatos/novo");
	await page.getByRole("textbox", { name: /^Nome completo/ }).fill("Marina Souza");
	await page.getByRole("textbox", { name: /^E-mail/ }).fill("marina.exemplo.souza@exemplo.com.br");
	await capturar(page, "1 e-mail no formulario");

	await page.getByLabel("Foto do contato").setInputFiles({
		name: "foto-do-celular.png",
		mimeType: "image/png",
		buffer: Buffer.from(png({ width: 1200, height: 1600, noise: true })),
	});
	await page.waitForTimeout(ESPERA_MS);
	await capturar(page, "2 foto grande");
	const usar = page.getByRole("button", { name: "Usar foto" });
	if (await usar.isVisible()) await usar.click();

	const adicionar = page.getByLabel("Adicionar Documento");
	await adicionar.setInputFiles([
		{ name: "rg.png", mimeType: "image/png", buffer: Buffer.from(png()) },
		{
			name: "comprovante.docx",
			mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
			buffer: Buffer.from("documento de exemplo"),
		},
	]);
	// Os arquivos aceitos e o aviso dos recusados ficam em volta desta linha.
	await page.getByText("Os documentos serão enviados ao salvar o contato.").evaluate((elemento) => {
		elemento.scrollIntoView({ block: "center" });
	});
	await page.waitForTimeout(ESPERA_MS);
	await capturar(page, "3 documentos");

	const salvar = page.getByRole("button", { name: "Salvar contato" });
	const campoCpf = page.getByRole("textbox", { name: /^CPF/ });
	await campoCpf.fill(documento);
	await salvar.click();
	await expect(page.getByRole("alert").first()).toContainText("Já existe um contato");
	await page.waitForTimeout(ESPERA_MS);
	await capturar(page, "4 contato repetido");

	await campoCpf.fill("111.111.111-11");
	await page.getByRole("textbox", { name: /^DDD e número/ }).fill(`00${phone().slice(-10)}`);
	await salvar.click();
	await page.waitForTimeout(ESPERA_MS * 4);
	await capturar(page, "5 dados falsos");
});
