import JSZip from "jszip";
import { readFile } from "node:fs/promises";
import {
	contactWriteResponse,
	propertyCreatedResponse,
	propertyDetailResponse,
	agreementWriteResponse,
	agreementDetailResponse,
	createdIdResponse,
} from "@crm/shared";
import { buildContact, buildProperty, checked, buildDocumentPdf } from "@crm/testing";
import { entrar, expect, expectAccessible, test } from "../fixtures";
test("contratos têm seleção lateral e defaults de vencimento", async ({ page }) => {
	await entrar(page, "gerente");
	await page.goto("/contratos?modalidade=locacao");
	await expect(page.getByText("Nenhum contrato selecionado", { exact: true })).toBeVisible();
	await expect(page.getByLabel("Mês de referência")).toBeVisible();
	await page.getByRole("link", { name: "+ Novo contrato", exact: true }).click();
	await expect(page.getByRole("combobox", { name: /Forma de pagamento/ })).toHaveValue("boleto");
	await page.getByRole("textbox", { name: "Início", exact: true }).fill("31/01/2028");
	await expect(page.getByRole("spinbutton", { name: "Dia de pagamento", exact: true })).toHaveValue(
		"31",
	);
	await expect(page.getByRole("textbox", { name: "Término", exact: true })).toHaveValue(
		"31/01/2029",
	);
	await expect(page.getByRole("button", { name: "Hoje", exact: true })).toBeVisible();
	await page.getByRole("textbox", { name: "Aluguel mensal", exact: true }).fill("250000");
	await expect(page.getByRole("textbox", { name: "Administração (R$)", exact: true })).toHaveValue(
		/250,00/,
	);
	await page.getByRole("textbox", { name: "Administração (R$)", exact: true }).fill("20000");
	await expect(page.getByText("Referência: 10%", { exact: true })).toBeVisible();
	await expect(
		page
			.locator("section")
			.filter({ has: page.getByRole("heading", { name: "Condições e assinatura", exact: true }) })
			.getByRole("checkbox", { name: "Com administração" }),
	).toBeChecked();
});

test("imóvel preenche proprietário e cônjuge sem abrir outro cadastro", async ({ page, api }) => {
	const gerente = await api.como("gerente");
	const dono = checked(
		await gerente.post(
			"/api/contatos",
			buildContact({ nome: "Proprietário automático QA", tipo_pessoa: "fisica" }),
		),
		201,
		contactWriteResponse,
	).dados;
	const conjuge = checked(
		await gerente.post(
			"/api/contatos",
			buildContact({ nome: "Cônjuge automático QA", tipo_pessoa: "fisica" }),
		),
		201,
		contactWriteResponse,
	).dados;
	expect(
		(
			await gerente.post(`/api/contatos/${dono.id}/relacoes`, {
				contato_id: conjuge.id,
				tipo: "conjuge",
			})
		).status,
	).toBe(200);
	const imovel = checked(
		await gerente.post(
			"/api/imoveis",
			buildProperty({ finalidade: "aluguel", proprietarios: [{ id: dono.id, percentual: 100 }] }),
		),
		201,
		propertyCreatedResponse,
	).dados;
	await entrar(page, "gerente");
	await page.goto("/contratos/novo?modalidade=locacao");
	await page.getByRole("button", { name: "Imóvel", exact: true }).click();
	await page
		.getByRole("combobox", { name: "Pesquisar Imóvel" })
		.fill(imovel.codigo_referencia ?? "");
	await page.getByRole("option", { name: new RegExp(imovel.codigo_referencia ?? "") }).click();
	await expect(page.locator("summary").filter({ hasText: dono.nome })).toBeVisible();
	await expect(page.getByRole("button", { name: /Selecionar cônjuge cadastrado/ })).toContainText(
		conjuge.nome,
	);
});

test("venda permite ajustar comissão e datas; gestão configura imóveis próprios", async ({
	page,
}, testInfo) => {
	await entrar(page, "gerente");
	await page.goto("/contratos/novo?modalidade=venda");
	await expect(page.getByLabel("Comissão (%)", { exact: true })).toHaveValue("5");
	await page.getByLabel("Valor", { exact: true }).fill("20000000");
	await expect(page.getByLabel("Comissão (R$)", { exact: true })).toHaveValue(/10.000,00/);
	await page.getByLabel("Comissão (%)", { exact: true }).fill("6");
	await expect(page.getByLabel("Comissão (R$)", { exact: true })).toHaveValue(/12.000,00/);
	await expect(page.getByLabel("Data de pagamento", { exact: true })).toBeVisible();
	await expect(page.getByLabel("Data de finalização", { exact: true })).toBeVisible();
	await page.goto("/administracao");
	await page.getByRole("link", { name: /Imóveis próprios/ }).click();
	await expect(page.getByRole("heading", { name: "Imóveis próprios", exact: true })).toBeVisible();
	const primeiro = page.locator("details.crm-contract-person").first();
	const nomeProprietario =
		(await primeiro.locator("summary").innerText()).split(" ·")[0]?.trim() ?? "";
	await primeiro.locator("summary").click();
	await primeiro.getByRole("checkbox").first().check();
	await page.getByRole("button", { name: "Salvar configuração" }).click();
	await expect(page.getByRole("status")).toContainText("Configuração salva");
	for (const width of [1280, 390]) {
		await page.setViewportSize({ width, height: 900 });
		await page.getByLabel("Pesquisar proprietário").fill(nomeProprietario);
		await page.screenshot({
			path: testInfo.outputPath(`proprios-${String(width)}.png`),
			fullPage: true,
		});
		expect(
			await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
		).toBe(true);
	}
});

test("venda carrega cônjuge uma vez e mostra documentos do imóvel", async ({ page, api }, info) => {
	const gerente = await api.como("gerente");
	const criar = async (nome: string) =>
		checked(
			await gerente.post("/api/contatos", buildContact({ nome, tipo_pessoa: "fisica" })),
			201,
			contactWriteResponse,
		).dados;
	const dono = await criar("Vendedor principal teste"),
		conjuge = await criar("Cônjuge do vendedor teste"),
		comprador = await criar("Comprador da venda teste");
	expect(
		(
			await gerente.post(`/api/contatos/${dono.id}/relacoes`, {
				tipo: "conjuge",
				contato_id: conjuge.id,
			})
		).status,
	).toBe(200);
	const imovel = checked(
		await gerente.post("/api/imoveis", buildProperty({ finalidade: "venda" })),
		201,
		propertyCreatedResponse,
	).dados;
	const doc = checked(
		await gerente.upload(
			`/api/imoveis/${imovel.id}/documentos?tipo=inteiro_teor`,
			buildDocumentPdf(),
			"application/pdf",
			"Inteiro teor QA.pdf",
		),
		201,
		createdIdResponse,
	).dados;
	const parte = (c: { id: string; nome: string }) => ({
		contato_id: c.id,
		nome: c.nome,
		tipo_pessoa: "fisica",
	});
	checked(
		await gerente.post("/api/contratos", {
			dados: {
				externo: true,
				modalidade: "venda",
				titulo: "Venda casal QA",
				imovel_id: imovel.id,
				aluguel: "200000.00",
				inicio: "2026-10-17",
				fim: "",
				locadores: [parte(dono)],
				locatarios: [parte(comprador)],
				financeiro: {
					comissao_percentual: "6",
					comissao_valor: "12000.00",
					pagamento: "2026-11-17",
					finalizacao: "2026-12-17",
				},
			},
		}),
		201,
		agreementWriteResponse,
	);
	await entrar(page, "gerente");
	await page.goto("/contratos?modalidade=venda");
	await page.getByRole("button").filter({ hasText: comprador.nome }).click();
	const ficha = page.locator(".crm-agreement-detail");
	await expect(ficha.getByText(`Cônjuge: ${conjuge.nome}`, { exact: true })).toBeVisible();
	await expect(ficha.getByText(/6% · R\$.*12.000,00/)).toBeVisible();
	await expect(ficha.getByText("17/12/2026", { exact: true })).toBeVisible();
	await expect(ficha.getByRole("link", { name: "Baixar documento" })).toHaveAttribute(
		"href",
		`/api/documentos/${doc.id}`,
	);
	await expect(ficha.getByRole("heading", { name: "Fiadores", exact: true })).toHaveCount(0);
	await expect(ficha.getByRole("heading", { name: "Seguros", exact: true })).toHaveCount(0);
	await page.goto("/contratos/novo?modalidade=venda");
	await page.getByRole("button", { name: "+ Adicionar vendedor", exact: true }).click();
	await page
		.getByRole("button", { name: "Preencher a partir de um contato (Vendedor)", exact: true })
		.last()
		.click();
	await page
		.getByRole("combobox", { name: "Pesquisar Preencher a partir de um contato (Vendedor)" })
		.fill(dono.nome);
	await page.getByRole("option", { name: dono.nome, exact: true }).click();
	await expect(page.getByRole("heading", { name: `Cônjuge de ${dono.nome}` })).toBeVisible();
	await page.getByRole("button", { name: "+ Adicionar vendedor", exact: true }).click();
	await page
		.getByRole("button", { name: "Preencher a partir de um contato (Vendedor)", exact: true })
		.last()
		.click();
	await page
		.getByRole("combobox", { name: "Pesquisar Preencher a partir de um contato (Vendedor)" })
		.fill(conjuge.nome);
	await expect(page.getByRole("option", { name: conjuge.nome, exact: true })).toHaveCount(0);
	await page.keyboard.press("Escape");
	await page.getByRole("button", { name: "+ Adicionar comprador", exact: true }).click();
	await expect(
		page.getByRole("button", { name: "Preencher a partir de um contato (Comprador)", exact: true }),
	).toBeVisible();
	for (const width of [1280, 390]) {
		await page.setViewportSize({ width, height: 900 });
		await page.screenshot({ path: info.outputPath(`venda-${String(width)}.png`), fullPage: true });
		expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
			true,
		);
	}
});

test("download de contrato mostra erro sem baixar JSON e permite tentar novamente", async ({
	page,
	api,
}, testInfo) => {
	const gerente = await api.como("gerente");
	const dono = checked(
		await gerente.post("/api/contatos", buildContact({ nome: "Dono download QA" })),
		201,
		contactWriteResponse,
	).dados;
	const inquilino = checked(
		await gerente.post("/api/contatos", buildContact({ nome: "Inquilino download QA" })),
		201,
		contactWriteResponse,
	).dados;
	const imovel = checked(
		await gerente.post("/api/imoveis", buildProperty({ finalidade: "aluguel" })),
		201,
		propertyCreatedResponse,
	).dados;
	const parte = (c: { id: string; nome: string }) => ({
		contato_id: c.id,
		nome: c.nome,
		tipo_pessoa: "fisica",
	});
	const c = checked(
		await gerente.post("/api/contratos", {
			dados: {
				externo: true,
				modalidade: "locacao",
				com_administracao: true,
				titulo: "Download ADM QA",
				imovel_id: imovel.id,
				aluguel: "2000.00",
				inicio: "2026-01-01",
				fim: "2030-01-01",
				locadores: [parte(dono)],
				locatarios: [parte(inquilino)],
			},
		}),
		201,
		agreementWriteResponse,
	).dados;
	await entrar(page, "gerente");
	await page.goto("/contratos?modalidade=locacao");
	await page.getByRole("button").filter({ hasText: inquilino.nome }).click();
	let downloads = 0;
	page.on("download", () => downloads++);
	await page.route(`**/api/contratos/${c.id}/baixar/docx?tipo=administracao`, (route) =>
		route.fulfill({
			status: 422,
			contentType: "application/json",
			body: JSON.stringify({ sucesso: false, mensagem: "Dados necessários para gerar o arquivo." }),
		}),
	);
	await page
		.getByRole("button", { name: "Baixar Word da administração de Download ADM QA" })
		.click();
	await expect(page.getByRole("alert").filter({ hasText: "Dados necessários" })).toBeVisible();
	expect(downloads).toBe(0);
	for (const width of [1280, 390]) {
		await page.setViewportSize({ width, height: 900 });
		await page.screenshot({
			path: testInfo.outputPath(`download-${String(width)}.png`),
			fullPage: true,
		});
		expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
			true,
		);
	}
	await page.unroute(`**/api/contratos/${c.id}/baixar/docx?tipo=administracao`);
	await page.route(`**/api/contratos/${c.id}/baixar/docx?tipo=administracao`, (route) =>
		route.fulfill({
			status: 200,
			contentType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
			body: Buffer.from("PK fixture word"),
		}),
	);
	const download = page.waitForEvent("download");
	await page
		.getByRole("button", { name: "Baixar Word da administração de Download ADM QA" })
		.click();
	expect((await download).suggestedFilename()).toMatch(/\.docx$/);
	await expect(page.getByRole("alert").filter({ hasText: "Dados necessários" })).toHaveCount(0);
});

test("método de repasse pertence ao contato e persiste na edição", async ({
	page,
	api,
}, testInfo) => {
	const gerente = await api.como("gerente");
	const c = checked(
		await gerente.post("/api/contatos", buildContact()),
		201,
		contactWriteResponse,
	).dados;
	await entrar(page, "gerente");
	await page.goto(`/contatos/${c.id}?editar=1`);
	const method = page.getByRole("combobox", { name: "Método de repasse", exact: true });
	await expect(method).toHaveValue("transferencia");
	await method.selectOption("pix");
	await page.getByRole("button", { name: "Salvar contato" }).click();
	await page.goto(`/contatos/${c.id}?editar=1`);
	await expect(method).toHaveValue("pix");
	for (const width of [1280, 390]) {
		await page.setViewportSize({ width, height: 900 });
		await method.scrollIntoViewIfNeeded();
		await page.screenshot({ path: testInfo.outputPath(`repasse-${String(width)}.png`) });
		expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
			true,
		);
	}
	await page.goto("/contratos/novo?modalidade=locacao");
	await expect(page.getByRole("combobox", { name: /Método de repasse/ })).toHaveCount(0);
	await expect(page.getByRole("combobox", { name: /Forma de pagamento/ })).toHaveValue("boleto");
});

test("imóveis próprios adiciona contato e seleciona imóveis na lateral", async ({
	page,
	api,
}, testInfo) => {
	const gerente = await api.como("gerente");
	const owner = checked(
		await gerente.post("/api/contatos", buildContact({ nome: "Proprietário seletivo QA" })),
		201,
		contactWriteResponse,
	).dados;
	for (const numero of ["101", "202"])
		checked(
			await gerente.post(
				"/api/imoveis",
				buildProperty({
					logradouro: "Rua Seleção QA",
					numero,
					proprietarios: [{ id: owner.id, percentual: 100 }],
				}),
			),
			201,
			propertyCreatedResponse,
		);
	await entrar(page, "gerente");
	await page.goto("/administracao/imoveis-proprios");
	await expect(page.getByText("Nenhum contato selecionado", { exact: true })).toBeVisible();
	await expect(page.getByRole("button", { name: new RegExp(owner.nome) })).toHaveCount(0);
	await page.getByRole("button", { name: "Adicionar contato", exact: true }).click();
	await page.getByRole("combobox", { name: "Pesquisar Adicionar contato" }).fill(owner.nome);
	await page.getByRole("option", { name: owner.nome, exact: true }).click();
	await expect(page.getByRole("heading", { name: owner.nome, exact: true })).toBeVisible();
	await page.getByRole("checkbox", { name: "Todos os imóveis", exact: true }).check();
	await page.getByRole("button", { name: "Remover contato", exact: true }).click();
	await expect(
		page.getByRole("alert").filter({ hasText: "Remova os imóveis próprios" }),
	).toBeVisible();
	await expect(page.getByText("Sem inquilino vinculado", { exact: true })).toHaveCount(2);
	await page.getByRole("checkbox", { name: /Rua Seleção QA, 101/ }).uncheck();
	await page.getByRole("button", { name: "Salvar configuração" }).click();
	await expect(page.getByRole("status")).toContainText("Configuração salva");
	await page.reload();
	await page.getByRole("button", { name: new RegExp(owner.nome) }).click();
	await expect(page.getByRole("checkbox", { name: /Rua Seleção QA, 101/ })).not.toBeChecked();
	await expect(page.getByRole("checkbox", { name: /Rua Seleção QA, 202/ })).toBeChecked();
	for (const width of [1280, 390]) {
		await page.setViewportSize({ width, height: 900 });
		await page.screenshot({
			path: testInfo.outputPath(`proprios-${String(width)}.png`),
			fullPage: true,
		});
		expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
			true,
		);
	}
	await page.getByRole("checkbox", { name: /Rua Seleção QA, 202/ }).uncheck();
	await page.getByRole("button", { name: "Remover contato", exact: true }).click();
	await page.getByRole("button", { name: "Salvar configuração" }).click();
	await expect(page.getByRole("status")).toContainText("Configuração salva");
	await page.reload();
	await expect(page.getByRole("button", { name: new RegExp(owner.nome) })).toHaveCount(0);
	await page.goto("/administracao");
	await expect(page.locator(".crm-management-card h2")).toHaveText([
		"Alterações",
		"Exclusões",
		"Imóveis próprios",
	]);
});

test("administração ordena atalhos compactos", async ({ page }, testInfo) => {
	await entrar(page, "administrador");
	await page.goto("/administracao");
	await expect(page.locator(".crm-management-card h2")).toHaveText([
		"Novo usuário",
		"Alterações",
		"Exclusões",
		"Imóveis próprios",
	]);
	for (const width of [1280, 390]) {
		await page.setViewportSize({ width, height: 900 });
		await page.screenshot({
			path: testInfo.outputPath(`administracao-${String(width)}.png`),
			fullPage: true,
		});
		expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
			true,
		);
	}
});

test("características da vistoria editam só o inventário e preservam o imóvel", async ({
	page,
	api,
}, info) => {
	const g = await api.como("gerente");
	const p = checked(
		await g.post(
			"/api/imoveis",
			buildProperty({
				tipo_imovel: "apartamento",
				quartos: 3,
				suites: 1,
				banheiros: 2,
				vagas_garagem: 2,
				mobiliado: true,
				caracteristicas: ["microondas", "fogao", "geladeira", "cama_casal", "sofa"],
			}),
		),
		201,
		propertyCreatedResponse,
	).dados;
	await entrar(page, "gerente");
	await page.goto(`/imovel/${p.id}/editar?vistoria=1`);
	await expect(
		page.getByRole("heading", { name: "Características para vistoria", exact: true }),
	).toBeVisible();
	await expect(page.getByLabel("Logradouro e número")).toHaveCount(0);
	await page.getByLabel("Salas", { exact: true }).fill("2");
	await page.getByLabel("Quintais", { exact: true }).fill("1");
	await page.getByLabel("Terraços", { exact: true }).fill("1");
	await page.getByLabel("Varandas", { exact: true }).fill("1");
	await page.getByLabel("Lavabos", { exact: true }).fill("1");
	await expectAccessible(page);
	await expect(page.getByRole("heading", { name: "Mobília por ambiente" })).toBeVisible();
	await expect(
		page
			.getByRole("group", { name: "Cozinha", exact: true })
			.getByRole("checkbox", { name: "Geladeira", exact: true }),
	).toBeChecked();
	await expect(page.getByRole("group", { name: "Infraestrutura", exact: true })).toHaveCount(0);
	await expect(page.getByRole("group", { name: "Áreas Comuns", exact: true })).toHaveCount(0);

	await page
		.getByRole("group", { name: "Quarto 1", exact: true })
		.getByRole("checkbox", { name: "Cama de casal", exact: true })
		.check();
	await expect(
		page
			.getByRole("group", { name: "Quarto 2", exact: true })
			.getByRole("checkbox", { name: "Cama de casal", exact: true }),
	).not.toBeChecked();
	await page
		.getByRole("group", { name: "Sala 1", exact: true })
		.getByRole("checkbox", { name: "Sofá", exact: true })
		.check();
	await expect(
		page
			.getByRole("group", { name: "Cozinha", exact: true })
			.getByRole("checkbox", { name: "Cama de casal", exact: true }),
	).toHaveCount(0);

	await page.getByLabel("Cozinhas", { exact: true }).fill("1");
	await expect(
		page
			.getByRole("group", { name: "Cozinha", exact: true })
			.getByRole("checkbox", { name: "Micro-ondas", exact: true }),
	).toBeChecked();

	for (const width of [1280, 390]) {
		await page.setViewportSize({ width, height: 900 });
		await page.screenshot({
			path: info.outputPath(`vistoria-${String(width)}.png`),
			fullPage: true,
		});
		expect(
			await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
		).toBe(true);
	}
	await page.getByRole("button", { name: "Salvar características", exact: true }).click();
	await expect(page).toHaveURL(new RegExp(`/imovel/${p.id}$`));
	await page.goto(`/imovel/${p.id}/editar?vistoria=1`);
	await expect(page.getByLabel("Salas", { exact: true })).toHaveValue("2");
	await expect(
		page
			.getByRole("group", { name: "Cozinha", exact: true })
			.getByRole("checkbox", { name: "Micro-ondas", exact: true }),
	).toBeChecked();
	await expect(page.getByLabel("Quintais", { exact: true })).toHaveValue("1");
	await expect(page.getByLabel("Terraços", { exact: true })).toHaveValue("1");
	await expect(
		page
			.getByRole("group", { name: "Quarto 1", exact: true })
			.getByRole("checkbox", { name: "Cama de casal", exact: true }),
	).toBeChecked();
	const salvo = checked(await g.get(`/api/imoveis/${p.id}`), 200, propertyDetailResponse).dados;
	expect(salvo.dados_complementares?.vistoria_mobilia?.["quartos:1"]).toContain("cama_casal");

	const partes = [];
	for (const nome of ["Locador da vistoria QA", "Inquilino da vistoria QA"]) {
		const c = checked(
			await g.post("/api/contatos", buildContact({ nome })),
			201,
			contactWriteResponse,
		).dados;
		partes.push({ contato_id: c.id, nome: c.nome, tipo_pessoa: "fisica" });
	}
	const ano = new Date().getFullYear();
	const contrato = checked(
		await g.post("/api/contratos", {
			dados: {
				externo: true,
				modalidade: "locacao",
				titulo: "Vistoria pela ficha QA",
				imovel_id: p.id,
				aluguel: "1500.00",
				inicio: `${String(ano)}-01-01`,
				fim: `${String(ano + 1)}-12-31`,
				locadores: [partes[0]],
				locatarios: [partes[1]],
				com_administracao: false,
			},
		}),
		201,
		agreementWriteResponse,
	).dados;
	await page.goto("/contratos?modalidade=locacao");
	await page.getByRole("button").filter({ hasText: "Inquilino da vistoria QA" }).click();
	const ficha = page.locator(".crm-agreement-detail");
	await expect(
		ficha.getByRole("link", { name: "Adicionar características", exact: true }),
	).toHaveAttribute("href", `/contratos?modalidade=locacao&contrato=${contrato.id}&vistoria=1`);
	await ficha.getByRole("link", { name: "Adicionar características", exact: true }).click();
	await expect(
		page.getByRole("heading", { name: "Características para vistoria", exact: true }),
	).toBeVisible();
	await expect(page.getByLabel("Terraços", { exact: true })).toHaveValue("1");
	await expectAccessible(page);
	await page.getByRole("link", { name: "← Voltar ao contrato", exact: true }).click();
	await expect(
		page.getByRole("button").filter({ hasText: "Inquilino da vistoria QA" }),
	).toHaveAttribute("aria-pressed", "true");
	await expect(
		ficha.getByRole("heading", { name: "Vistoria de entrada", exact: true }),
	).toBeVisible();
	await expect(
		ficha.getByRole("heading", { name: "Vistoria de saída", exact: true }),
	).toBeVisible();
	await expect(ficha.getByRole("combobox", { name: "Tipo de documento" })).toBeVisible();
	await expect(
		ficha.getByRole("link", { name: "Visualizar Vistoria de entrada", exact: true }),
	).toHaveCount(0);
	await expect(
		ficha.getByRole("link", { name: "Visualizar Vistoria de saída", exact: true }),
	).toHaveCount(0);
	await expect(
		ficha.getByRole("link", { name: "Visualizar Vistoria base", exact: true }),
	).toBeVisible();

	await expect(ficha.getByText("Anexe documento", { exact: true })).toHaveCount(2);
	const download = page.waitForEvent("download");
	await ficha.getByRole("button", { name: "Download Excel", exact: true }).first().click();
	const baixado = await download;
	expect(baixado.suggestedFilename()).toBe("Vistoria base.xlsx");
	const zip = await JSZip.loadAsync(await readFile(await baixado.path()));
	const worksheet = zip.file("xl/worksheets/sheet1.xml");
	if (!worksheet) throw new Error("A planilha baixada não contém a vistoria.");
	const sheet = await worksheet.async("string");
	for (const item of ["Cama de casal", "Sofá", "Fogão", "Geladeira", "Micro-ondas"])
		expect(sheet).toContain(item);
	expect(sheet).not.toContain("Vaga de garagem");
	await expect(
		ficha.locator(`a[href="/api/contratos/${contrato.id}/vistoria/pdf?visualizar=1"]`).first(),
	).toHaveAttribute("target", "_blank");
	for (const [nome, categoria] of [
		["Entrada original.pdf", "vistoria_entrada"],
		["Entrada atualizada.pdf", "vistoria_entrada"],
		["Saída.pdf", "vistoria_saida"],
	] as const) {
		await ficha.getByRole("combobox", { name: "Tipo de documento" }).selectOption(categoria);
		await ficha.locator('input[type="file"]').setInputFiles({
			name: nome,
			mimeType: "application/pdf",
			buffer: Buffer.from(buildDocumentPdf()),
		});
		await expect(
			ficha.getByRole("button", { name: "Adicionar documento", exact: true }),
		).toBeVisible();
		await expect(ficha.getByRole("status")).toContainText("Documento atualizado");
		await expect(
			ficha.getByRole("link", { name: new RegExp(nome.replace(".", "\\.")) }),
		).toBeVisible();
	}
	await expectAccessible(page);
	for (const width of [1280, 390]) {
		await page.setViewportSize({ width, height: 900 });
		const titulos = await ficha.locator(".crm-inspection-columns h3").all();
		expect(titulos).toHaveLength(3);
		const boxes = await Promise.all(titulos.map((t) => t.boundingBox()));
		expect(
			Math.max(...boxes.map((b) => b?.y ?? Number.NaN)) -
				Math.min(...boxes.map((b) => b?.y ?? Number.NaN)),
		).toBeLessThan(2);
		await page.screenshot({
			path: info.outputPath(`documentos-${String(width)}.png`),
			fullPage: true,
		});
		expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
			true,
		);
	}
	await ficha.getByRole("link", { name: "Adicionar características", exact: true }).click();
	await expect(
		page.getByRole("heading", { name: "Características para vistoria", exact: true }),
	).toBeVisible();
	await page.getByRole("button", { name: "Salvar características", exact: true }).click();
	await expect(
		page.getByRole("button").filter({ hasText: "Inquilino da vistoria QA" }),
	).toHaveAttribute("aria-pressed", "true");
	await page.goto(`/contratos/${contrato.id}`);
	await expect(page.locator("summary").filter({ hasText: "Locador da vistoria QA" })).toBeVisible();
	await page.getByRole("combobox", { name: /Garantia/ }).selectOption("seguro");
	await page.getByLabel("Condomínio", { exact: true }).fill("0");
	await page.getByRole("button", { name: "Salvar contrato", exact: true }).click();
	await expect(page).toHaveURL(/\/contratos\?modalidade=locacao$/);
	const atualizado = checked(
		await g.get(`/api/contratos/${contrato.id}`),
		200,
		agreementDetailResponse,
	).dados;
	expect(atualizado.dados.externo).toBe(true);
	expect("garantia" in atualizado.dados && atualizado.dados.garantia).toBe("seguro");
	expect(atualizado.arquivos).toHaveLength(3);
	await page.goto(
		`/imovel/00000000-0000-4000-8000-000000000000/editar?vistoria=1&contrato=${contrato.id}&modalidade=locacao`,
	);
	await expect(
		page.getByRole("heading", { name: "Características para vistoria", exact: true }),
	).toBeVisible();
	await expect(page.getByLabel("Salas", { exact: true })).toHaveValue("2");
});

test("locação externa usa condições e apresentação do editor de locação", async ({ page }) => {
	await entrar(page, "gerente");
	await page.goto("/contratos/novo?modalidade=locacao&externo=1");
	await expect(page.getByRole("combobox", { name: /Garantia/ })).toBeVisible();
	await expect(page.getByRole("combobox", { name: /Forma de pagamento/ })).toHaveValue("boleto");
	await page.getByRole("textbox", { name: "Início", exact: true }).fill("31/01/2028");
	await expect(page.getByRole("textbox", { name: "Término", exact: true })).toHaveValue(
		"31/01/2029",
	);
	await expect(page.getByRole("spinbutton", { name: "Dia de pagamento", exact: true })).toHaveValue(
		"31",
	);
	await expect(page.getByRole("checkbox", { name: "Com administração" })).toBeChecked();
	await expect(page.getByText("Selecionar contrato (PDF ou Word)", { exact: true })).toBeVisible();
});

test("edição mantém seleção, negocia administração e anexa/exclui com confirmação", async ({
	page,
	api,
}, info) => {
	const g = await api.como("gerente");
	const criar = async (nome: string) =>
		checked(await g.post("/api/contatos", buildContact({ nome })), 201, contactWriteResponse).dados;
	const dono = await criar("Dono fluxo documentos QA"),
		inq = await criar("Inquilino fluxo documentos QA");
	const imovel = checked(
		await g.post("/api/imoveis", buildProperty({ finalidade: "aluguel" })),
		201,
		propertyCreatedResponse,
	).dados;
	const c = checked(
		await g.post("/api/contratos", {
			dados: {
				externo: true,
				modalidade: "locacao",
				com_administracao: true,
				titulo: "Fluxo documentos QA",
				imovel_id: imovel.id,
				aluguel: "2000.00",
				inicio: "2026-01-01",
				fim: "2030-01-01",
				locadores: [{ contato_id: dono.id, nome: dono.nome, tipo_pessoa: "fisica" }],
				locatarios: [{ contato_id: inq.id, nome: inq.nome, tipo_pessoa: "fisica" }],
			},
		}),
		201,
		agreementWriteResponse,
	).dados;
	await entrar(page, "gerente");
	await page.goto(`/contratos/${c.id}`);
	await page.getByRole("link", { name: "← Voltar aos contratos", exact: true }).click();
	await expect(page.getByRole("button").filter({ hasText: inq.nome })).toHaveAttribute(
		"aria-pressed",
		"true",
	);
	const ficha = page.locator(".crm-agreement-detail");
	await expect(ficha.getByRole("combobox", { name: "Contrato base", exact: true })).toBeVisible();
	await ficha.getByRole("link", { name: "Editar Fluxo documentos QA" }).click();
	await page.getByRole("textbox", { name: "Administração (R$)", exact: true }).fill("17550");
	await page.getByRole("combobox", { name: /Garantia/ }).selectOption("seguro");
	await page
		.getByRole("textbox", { name: "Endereço completo do imóvel", exact: true })
		.fill("Rua QA, 123, João Pessoa");
	await page.getByRole("textbox", { name: "Condomínio", exact: true }).fill("0");
	await page.getByRole("button", { name: "Salvar contrato", exact: true }).click();
	await expect(page).toHaveURL(/contratos\?modalidade=locacao$/);
	const salvo = checked(await g.get(`/api/contratos/${c.id}`), 200, agreementDetailResponse).dados;
	expect(salvo.dados.administracao_valor).toBe("175.50");
	await page.getByRole("button").filter({ hasText: inq.nome }).click();
	await expect(ficha.getByText(/10% · R\$.*175,50/)).toBeVisible();
	const picker = page.waitForEvent("filechooser");
	await ficha.getByRole("button", { name: "Adicionar documento", exact: true }).click();
	await (
		await picker
	).setFiles({
		name: "Contrato QA.pdf",
		mimeType: "application/pdf",
		buffer: Buffer.from(buildDocumentPdf()),
	});
	await expect(ficha.getByRole("status")).toContainText("Documento atualizado");
	page.once("dialog", (d) => d.dismiss());
	await ficha.getByRole("button", { name: "Excluir Contrato", exact: true }).click();
	await expect(ficha.getByRole("button", { name: "Excluir Contrato", exact: true })).toBeVisible();
	page.once("dialog", (d) => d.accept());
	await ficha.getByRole("button", { name: "Excluir Contrato", exact: true }).click();
	await expect(ficha.getByRole("status")).toContainText("Documento excluído");
	await expect(ficha.getByRole("button", { name: "Excluir Contrato", exact: true })).toHaveCount(0);
	for (const width of [1280, 390]) {
		await page.setViewportSize({ width, height: 900 });
		await page.screenshot({
			path: info.outputPath(`contratos-${String(width)}.png`),
			fullPage: true,
		});
		expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
			true,
		);
	}
});
