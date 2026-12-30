import { registrationLinkCreatedResponse } from "@crm/shared";
import { buildDocumentPdf, checked, cpf } from "@crm/testing";

import { capturar, entrar, expect, test } from "./apoio";

test("ficha cadastral: termo antes de enviar e na revisão", async ({ page, api }) => {
	const corretor = await api.como("corretor");
	const criarLink = async () =>
		checked(
			await corretor.post("/api/cadastro/links", { papel: "locatario", modalidade: "caucao" }),
			201,
			registrationLinkCreatedResponse,
		).dados.url;
	await page.goto(await criarLink());
	await page.getByLabel("Nome completo").fill("Ana Exemplo");
	const enviar = page.getByRole("button", { name: "Enviar cadastro" });
	await enviar.evaluate((alvo) => {
		alvo.scrollIntoView({ block: "end" });
	});
	await page.waitForTimeout(600);
	await capturar(page, "fim da ficha");

	// Uma ficha enviada, para a tela de revisão.
	const rota = `/api/publico/cadastros/${(await criarLink()).split("/").at(-1) ?? ""}`;
	await corretor.put(rota, {
		dados: {
			nome: "Beatriz Exemplo",
			cpf: cpf(),
			rg: "12345678",
			sexo: "feminino",
			nacionalidade: "Brasileira",
			estado_civil: "Solteiro(a)",
			profissao: "Professora",
			telefone: "83988887777",
			email: "beatriz@exemplo.com",
			endereco: {
				cep: "58000-000",
				logradouro: "Rua de Teste",
				numero: "10",
				bairro: "Centro",
				cidade: "João Pessoa",
				estado: "PB",
			},
		},
	});
	for (const tipo of ["identidade", "residencia", "renda_ir"])
		await corretor.request("POST", `${rota}/documentos/principal/${tipo}`, {
			body: buildDocumentPdf(),
			contentType: "application/pdf",
			headers: { "X-File-Name": `${tipo}.pdf` },
		});
	expect((await corretor.post(`${rota}/enviar`, { termo_versao: "1" })).status).toBe(200);
	await entrar(page, "gerente");
	await page.goto("/cadastro");
	await page
		.getByRole("article")
		.filter({ hasText: "Beatriz Exemplo" })
		.first()
		.evaluate((alvo) => {
			alvo.scrollIntoView({ block: "center" });
		});
	await page.waitForTimeout(400);
	await capturar(page, "revisao");
});
