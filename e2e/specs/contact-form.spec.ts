import { contactDetailResponse, contactWriteResponse } from "@crm/shared";
import { buildContact, checked, cpf, faker, phone, png, presente } from "@crm/testing";

import { entrar, expect, test } from "../fixtures";

import type { Page } from "@playwright/test";

import type { Api } from "../fixtures";

/** Largest original photo the form opens, plus one byte. */
const ACIMA_DO_LIMITE = 25 * 1024 * 1024 + 1;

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
	const link = aviso.getByRole("link", { name: "Abrir contato em nova aba" });
	// Sublinhado: sem isso o link não se distingue do resto do aviso.
	await expect(link).toHaveCSS("text-decoration-line", "underline");
	const aba = page.waitForEvent("popup");
	await link.click();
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

test("CPF, telefone e CEP falsos são apontados antes de enviar", async ({ page }) => {
	await novoContato(page, "corretor");
	const envios: string[] = [];
	page.on("request", (requisicao) => {
		if (requisicao.method() === "POST") envios.push(requisicao.url());
	});
	const campoCpf = page.getByRole("textbox", { name: /^CPF/ });
	const telefone = page.getByRole("textbox", { name: /^DDD e número/ });
	await campoCpf.fill("111.111.111-11");
	await telefone.fill("00000000000");
	await page.getByText("Endereço", { exact: true }).click();
	const cep = page.getByRole("textbox", { name: /^CEP/ });
	await cep.fill("123");
	await page.getByRole("button", { name: "Salvar contato" }).click();
	const aviso = page.getByRole("alert").filter({ hasText: "inválido" });
	await expect(aviso).toContainText("CPF inválido. Confira os números.");
	await expect(aviso).toContainText("Telefone inválido. Confira o DDD e o número.");
	await expect(aviso).toContainText("CEP inválido. Informe os 8 dígitos.");
	for (const campo of [campoCpf, telefone, cep])
		await expect(campo).toHaveAttribute("aria-invalid", "true");
	expect(envios).toEqual([]);
});

test("foto de mais de 2 MB é enquadrada e enviada já reduzida", async ({ page, api }) => {
	const nome = await novoContato(page, "gerente");
	const grande = Buffer.from(png({ width: 1200, height: 1600, noise: true }));
	expect(grande.length).toBeGreaterThan(2 * 1024 * 1024);
	await page
		.getByLabel("Foto do contato")
		.setInputFiles({ name: "celular.png", mimeType: "image/png", buffer: grande });
	const enquadrar = page.getByRole("dialog", { name: "Centralizar foto" });
	await enquadrar.getByRole("button", { name: "Usar foto" }).click();
	await page.getByRole("textbox", { name: /^DDD e número/ }).fill(phone());
	await page.getByRole("button", { name: "Salvar contato" }).click();
	await expect(page.getByRole("heading", { level: 1, name: nome })).toBeVisible();
	const contatoId = new URL(page.url()).pathname.split("/").at(-1) ?? "";
	const gerente = await api.como("gerente");
	const salvo = checked(
		await gerente.get(`/api/contatos/${contatoId}`),
		200,
		contactDetailResponse,
	).dados;
	expect(salvo.tem_foto).toBe(true);
	const foto = await gerente.get(`/api/contatos/${contatoId}/foto`);
	expect(foto.headers.get("content-type")).toBe("image/jpeg");
	expect(foto.bytes.length).toBeLessThanOrEqual(2 * 1024 * 1024);
});

test("foto que não abre, de outro formato ou enorme tem um aviso claro", async ({ page }) => {
	await novoContato(page, "corretor");
	const escolher = page.getByLabel("Foto do contato");
	await escolher.setInputFiles({
		name: "quebrada.jpg",
		mimeType: "image/jpeg",
		buffer: Buffer.from("isto não é uma imagem"),
	});
	const enquadrar = page.getByRole("dialog", { name: "Centralizar foto" });
	await expect(enquadrar.getByRole("alert")).toHaveText("Não foi possível abrir a imagem.");
	await enquadrar.getByRole("button", { name: "Cancelar" }).click();
	await escolher.setInputFiles({
		name: "foto.heic",
		mimeType: "image/heic",
		buffer: Buffer.from("heic"),
	});
	await expect(page.getByRole("alert").filter({ hasText: "Foto" })).toHaveText(
		"Foto: use JPEG, PNG ou WebP.",
	);
	await escolher.setInputFiles({
		name: "enorme.jpg",
		mimeType: "image/jpeg",
		buffer: Buffer.alloc(ACIMA_DO_LIMITE),
	});
	await expect(page.getByRole("alert").filter({ hasText: "Foto" })).toHaveText(
		"Foto: escolha um arquivo de até 25 MB.",
	);
	await expect(enquadrar).toBeHidden();
});

test("documentos: os aceitos entram e cada recusado aparece com o motivo", async ({ page }) => {
	await novoContato(page, "corretor");
	await page.getByLabel("Adicionar Documento").setInputFiles([
		{ name: "rg.png", mimeType: "image/png", buffer: Buffer.from(png()) },
		{
			name: "contrato.docx",
			mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
			buffer: Buffer.from("texto"),
		},
		{
			name: "escritura.pdf",
			mimeType: "application/pdf",
			buffer: Buffer.alloc(10 * 1024 * 1024 + 1),
		},
	]);
	await expect(page.getByRole("button", { name: "Remover rg.png" })).toBeVisible();
	await expect(page.getByRole("button", { name: "Remover contrato.docx" })).toHaveCount(0);
	const aviso = page.getByRole("alert").filter({ hasText: "contrato.docx" });
	await expect(aviso.getByRole("listitem")).toHaveText([
		"contrato.docx: formato não aceito (use PDF, JPEG, PNG ou WebP)",
		"escritura.pdf: maior que 10 MB",
	]);
});

test("no celular, o e-mail ocupa a largura toda", async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await novoContato(page, "corretor");
	const largura = async (rotulo: RegExp) =>
		presente((await page.getByRole("textbox", { name: rotulo }).boundingBox()) ?? undefined).width;
	expect(Math.abs((await largura(/^E-mail/)) - (await largura(/^CPF/)))).toBeLessThanOrEqual(2);
	// O campo vizinho não pode ficar na coluna estreita, com a opção cortada.
	const sexo = presente((await page.getByLabel("Sexo").boundingBox()) ?? undefined);
	expect(sexo.width).toBeGreaterThanOrEqual(140);
});
