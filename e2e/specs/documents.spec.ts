import { readFile } from "node:fs/promises";

import { propertyCreatedResponse } from "@crm/shared";
import { buildDocumentPdf, buildProperty, checked } from "@crm/testing";

import { entrar, expect, sair, test } from "../fixtures";

test("corretor anexa, baixa e remove um PDF da ficha", async ({ page, api }) => {
	const corretor = await api.como("corretor");
	const imovel = checked(
		await corretor.post(
			"/api/imoveis",
			buildProperty({ tipo_imovel: "casa", finalidade: "venda" }),
		),
		201,
		propertyCreatedResponse,
	).dados;
	const pdf = buildDocumentPdf();

	await entrar(page, "corretor");
	await page.goto(`/imovel/${imovel.id}`);
	await page.getByText(/preenchido/).click();
	await page.getByLabel("Tipo de documento").selectOption("Ficha Cadastral");
	await page.getByLabel("Anexar PDF").setInputFiles({
		name: "ficha-e2e.pdf",
		mimeType: "application/pdf",
		buffer: Buffer.from(pdf),
	});
	const link = page.getByRole("link", { name: /ficha-e2e\.pdf/ });
	await expect(link).toBeVisible();

	const [download] = await Promise.all([page.waitForEvent("download"), link.click()]);
	expect(download.suggestedFilename()).toBe("ficha-e2e.pdf");
	const caminho = await download.path();
	expect(new Uint8Array(await readFile(caminho))).toEqual(pdf);

	page.once("dialog", (dialogo) => void dialogo.accept());
	await page.getByRole("button", { name: "Remover ficha-e2e.pdf" }).click();
	await expect(link).toBeHidden();
});

test("o download de contrato é reservado à gestão", async ({ page, api }) => {
	const corretor = await api.como("corretor");
	const imovel = checked(
		await corretor.post(
			"/api/imoveis",
			buildProperty({ tipo_imovel: "casa", finalidade: "aluguel", status: "alugado" }),
		),
		201,
		propertyCreatedResponse,
	).dados;
	const enviado = await corretor.upload(
		`/api/imoveis/${imovel.id}/documentos?tipo=contrato`,
		buildDocumentPdf(),
		"application/pdf",
		"contrato-e2e.pdf",
	);
	expect(enviado.status).toBe(201);

	await entrar(page, "corretor");
	await page.goto(`/imovel/${imovel.id}`);
	await page.getByText(/preenchido/).click();
	await expect(page.getByText("contrato-e2e.pdf · download pela gestão")).toBeVisible();
	await expect(page.getByRole("link", { name: /contrato-e2e\.pdf/ })).toBeHidden();

	await sair(page);
	await entrar(page, "gerente");
	await page.goto(`/imovel/${imovel.id}`);
	await page.getByText(/preenchido/).click();
	await expect(page.getByRole("link", { name: /contrato-e2e\.pdf/ })).toBeVisible();
});
