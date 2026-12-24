import {
	agreementListResponse,
	agreementWriteResponse,
	contactWriteResponse,
	propertyCreatedResponse,
} from "@crm/shared";
import { buildContact, buildProperty, checked, cpf, faker } from "@crm/testing";

import { entrar, expect, expectAccessible, test } from "../fixtures";

/** Avisos do campo "Índice de reajuste" quando o documento não sai com um índice. */
const AVISO_TODOS =
	"O contrato sairá sem índice definido: o texto do modelo, “(IGPM ou IGP ou IPC, etc.)”, será mantido.";
const AVISO_SEM_REAJUSTE =
	"O contrato ainda sairá com a cláusula de reajuste anual do modelo. Revise o texto antes de assinar.";

/**
 * Creates a person contact through the API.
 *
 * @param sessao - Session that creates it.
 * @param sessao.post - Sends a POST request.
 * @param extra - Fields of the contact.
 *
 * @returns The created contact.
 */
async function pessoa(
	sessao: {
		post: (c: string, b: unknown) => Promise<never> | Promise<import("@crm/testing").StackResponse>;
	},
	extra: Parameters<typeof buildContact>[0],
) {
	return checked(
		await sessao.post(
			"/api/contatos",
			buildContact({
				tipo_pessoa: "fisica",
				cpf: cpf(),
				nome: `Contrato E2E ${faker.string.alphanumeric(6)}`,
				...extra,
			}),
		),
		201,
		contactWriteResponse,
	).dados;
}

test("gerente cria uma locação com caução, vê o Word e o PDF e exclui", async ({ page, api }) => {
	const gerente = await api.como("gerente");
	const imovel = checked(
		await gerente.post(
			"/api/imoveis",
			buildProperty({ tipo_imovel: "casa", finalidade: "aluguel" }),
		),
		201,
		propertyCreatedResponse,
	).dados;
	const proprietaria = await pessoa(gerente, {
		sexo: "feminino",
		profissao: "Professora",
		estado_civil: "solteira",
		nacionalidade: "Brasileira",
	});
	const inquilino = await pessoa(gerente, {
		sexo: "masculino",
		profissao: "Engenheiro",
		estado_civil: "solteiro",
	});
	await entrar(page, "gerente");
	await page.goto("/contratos");
	await expect(page.getByRole("heading", { name: "Contratos", level: 1 })).toBeVisible();
	await expectAccessible(page);
	await page.getByRole("link", { name: /Locação/ }).click();
	await expect(page.getByRole("heading", { name: "Contratos · Locação" })).toBeVisible();
	await page.getByRole("link", { name: "+ Novo contrato" }).click();
	await expect(page.getByRole("heading", { name: "Novo contrato" })).toBeVisible();
	await expectAccessible(page);

	await expect(page.getByRole("checkbox", { name: "Com administração" })).toBeChecked();
	await page.getByRole("checkbox", { name: "Com administração" }).uncheck();
	// Salvar sem preencher aponta o que falta e não envia nada.
	await page.getByRole("button", { name: "Salvar contrato" }).click();
	await expect(
		page.getByRole("alert").filter({ hasText: "Garantia: preenchimento obrigatório." }),
	).toBeVisible();

	await page.getByRole("combobox", { name: /^Garantia/ }).selectOption("caucao");
	await page.getByRole("button", { name: /^Imóvel: / }).click();
	await page
		.getByRole("combobox", { name: "Pesquisar Imóvel" })
		.fill(imovel.codigo_referencia ?? "");
	await page.getByRole("option", { name: new RegExp(imovel.codigo_referencia ?? "") }).click();
	await expect(page.getByRole("textbox", { name: /^Endereço completo do imóvel/ })).not.toHaveValue(
		"",
	);

	await page.getByRole("button", { name: "+ Adicionar proprietário" }).click();
	await page
		.getByRole("button", { name: /Preencher a partir de um contato \(Proprietário\)/ })
		.click();
	await page.getByRole("combobox", { name: /Pesquisar/ }).fill(proprietaria.nome);
	await page.getByRole("option", { name: proprietaria.nome, exact: true }).click();
	await expect(page.getByRole("textbox", { name: /^Profissão/ })).toHaveValue("Professora");
	await page
		.getByLabel("Endereço completo", { exact: false })
		.last()
		.fill("Rua do Proprietário, 10");

	await page.getByRole("button", { name: "+ Adicionar inquilino" }).click();
	await page
		.getByRole("button", { name: /Preencher a partir de um contato \(Inquilino\)/ })
		.click();
	await page.getByRole("combobox", { name: /Pesquisar/ }).fill(inquilino.nome);
	await page.getByRole("option", { name: inquilino.nome, exact: true }).click();

	await page.getByRole("textbox", { name: /^Início/ }).fill("10/10/2026");
	await expect(page.getByRole("textbox", { name: /^Término/ })).toHaveValue("10/10/2027");
	const indice = page.getByRole("combobox", { name: /^Índice de reajuste/ });
	await expect(indice).toHaveValue("Todos");
	await expect(indice).toHaveAccessibleDescription(AVISO_TODOS);
	await indice.selectOption("Sem reajuste");
	await expect(indice).toHaveAccessibleDescription(AVISO_SEM_REAJUSTE);
	await expect(page.getByText(AVISO_SEM_REAJUSTE)).toBeVisible();
	await indice.selectOption("IPCA");
	await expect(indice).toHaveValue("IPCA");
	await expect(indice).toHaveAccessibleDescription("");
	await indice.selectOption("Todos");
	await expect(page.getByText(AVISO_TODOS)).toBeVisible();
	await page.getByRole("textbox", { name: /^Aluguel mensal/ }).fill("150000");
	await page.getByLabel("Condomínio incluso").check();
	await page.getByRole("spinbutton", { name: /^Dia de pagamento/ }).fill("10");
	await page.getByRole("combobox", { name: /^Forma de pagamento/ }).selectOption("pix");
	await page.getByRole("textbox", { name: /^Valor da caução/ }).fill("300000");
	await expectAccessible(page);
	await page.getByRole("button", { name: "Salvar contrato" }).click();

	await expect(page.getByRole("heading", { name: "Contratos · Locação" })).toBeVisible();
	await page.getByLabel("Visualizar fora do mês").check();
	await page.getByRole("button").filter({ hasText: inquilino.nome }).click();
	const linha = page.locator(".crm-agreement-detail");
	await expect(linha).toContainText("R$ 1.500,00");
	await expect(linha).toContainText("10/10/2027");
	await expect(linha).toContainText(proprietaria.nome);
	await expect(page.getByRole("heading", { name: "Vigência", exact: true })).toBeVisible();
	await expect(page.getByRole("heading", { name: "Documentos", exact: true })).toBeVisible();
	await expect(page.getByRole("heading", { name: "Contrato ADM", exact: true })).toBeVisible();
	await expectAccessible(page);
	// O Word e o PDF saem da versão salva.
	const word = await gerente.get(
		`/api/contratos/${await idDoContrato(gerente, imovel.id)}/baixar/docx`,
	);
	expect(word.status).toBe(200);
	await page
		.getByRole("link", { name: /^Visualizar PDF de/ })
		.first()
		.waitFor();

	// Editar abre a versão 1 e mostra a pendência já resolvida; excluir libera o imóvel.
	await page
		.getByRole("link", { name: /^Editar / })
		.first()
		.click();
	await expect(page.getByRole("heading", { name: "Contrato de locação" })).toBeVisible();
	await expect(page.getByText("Versão 1 · Preenchimento e documentos")).toBeVisible();
	await expectAccessible(page);
	await page.goto("/contratos?modalidade=locacao");
	await page.getByLabel("Visualizar fora do mês").check();
	await page.getByRole("button").filter({ hasText: inquilino.nome }).click();
	page.once("dialog", (dialogo) => void dialogo.accept());
	await page
		.getByRole("button", { name: /^Excluir / })
		.first()
		.click();
	await expect(page.getByText("Nenhum contrato neste período.")).toBeVisible();
});

/**
 * Id of the agreement of a property, read from the list.
 *
 * @param sessao - Session that reads the list.
 * @param sessao.get - Sends a GET request.
 * @param imovelId - Property id.
 *
 * @returns The agreement id.
 */
async function idDoContrato(
	sessao: { get: (c: string) => Promise<import("@crm/testing").StackResponse> },
	imovelId: string,
): Promise<string> {
	const lista = checked(
		await sessao.get("/api/contratos?modalidade=locacao"),
		200,
		agreementListResponse,
	).dados;
	const detalhes = await Promise.all(
		lista.map(async (contrato) => ({
			id: contrato.id,
			imovel: (
				(await sessao.get(`/api/contratos/${contrato.id}`)).json as {
					dados?: { imovel_id?: string };
				}
			).dados?.imovel_id,
		})),
	);
	const achado = detalhes.find((detalhe) => detalhe.imovel === imovelId);
	if (!achado) throw new Error("Contrato do imóvel não encontrado.");
	return achado.id;
}

test("corretor prepara o contrato mas não baixa nem configura", async ({ page }) => {
	await entrar(page, "corretor");
	await page.goto("/contratos?modalidade=locacao");
	await expect(page.getByRole("heading", { name: "Contratos · Locação" })).toBeVisible();
	await expect(page.getByRole("link", { name: "Configuração padrão" })).toBeHidden();
	await expect(
		page.getByRole("combobox", { name: "Download de documentos base", exact: true }),
	).toBeHidden();
	await page.goto("/contratos/configuracao");
	await expect(page.getByRole("status")).toContainText("não tem permissão");
});

test("gestão altera a configuração padrão e baixa um modelo base", async ({ page, api }, info) => {
	const gerente = await api.como("gerente");
	const dono = await pessoa(gerente, {}),
		inq = await pessoa(gerente, {});
	const imovel = checked(
		await gerente.post("/api/imoveis", buildProperty({ finalidade: "aluguel" })),
		201,
		propertyCreatedResponse,
	).dados;
	const contrato = checked(
		await gerente.post("/api/contratos", {
			dados: {
				externo: true,
				modalidade: "locacao",
				titulo: "Modelos base QA",
				imovel_id: imovel.id,
				aluguel: "1500",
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
	await page.goto("/contratos/configuracao");
	await expect(page.getByRole("heading", { name: "Configuração padrão" })).toBeVisible();
	const indice = page.getByRole("combobox", { name: "Índice de reajuste" });
	await indice.selectOption("Todos");
	await expect(indice).toHaveAccessibleDescription(AVISO_TODOS);
	await indice.selectOption("IPCA");
	await expect(indice).toHaveAccessibleDescription("");
	await indice.selectOption("Sem reajuste");
	await expect(indice).toHaveAccessibleDescription(AVISO_SEM_REAJUSTE);
	await expectAccessible(page);
	await page.goto(`/contratos?modalidade=locacao&contrato=${contrato.id}`);
	const modelo = page.getByRole("combobox", { name: "Download de documentos base", exact: true });
	await expect(modelo).toBeVisible();
	await expect(
		page.getByRole("button", { name: /Download contrato base|Download Word/ }),
	).toHaveCount(0);
	await expect(page.locator(".crm-base-download").getByRole("button")).toHaveCount(1);
	await modelo.selectOption("seguro");
	const botao = page.getByRole("button", { name: "Download", exact: true });
	for (const width of [1280, 390]) {
		await page.setViewportSize({ width, height: 900 });
		await modelo.scrollIntoViewIfNeeded();
		const campo = await modelo.boundingBox(),
			download = await botao.boundingBox();
		expect(campo).not.toBeNull();
		expect(download).not.toBeNull();
		expect(download?.x ?? 0).toBeGreaterThanOrEqual((campo?.x ?? 0) + (campo?.width ?? 0));
		expect(Math.abs((download?.y ?? 0) - (campo?.y ?? 0))).toBeLessThan(5);
		await page.screenshot({ path: info.outputPath(`modelo-base-${String(width)}.png`) });
		expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
			true,
		);
	}
	const download = page.waitForEvent("download");
	await page.getByRole("button", { name: "Download", exact: true }).click();
	expect((await download).suggestedFilename()).toBe("Contrato base - Locação seguro-fiança.docx");
});

test("documentos base filtram pela modalidade e baixam a autorização e a ficha", async ({
	page,
}) => {
	test.setTimeout(60_000);
	await entrar(page, "gerente");
	const documentoBase = () =>
		page.getByRole("combobox", { name: "Download de documentos base", exact: true });
	const formato = () => page.getByRole("combobox", { name: "Formato do documento base" });
	const baixar = async () => {
		const download = page.waitForEvent("download");
		await page.getByRole("button", { name: "Download", exact: true }).click();
		return (await download).suggestedFilename();
	};
	await page.goto("/contratos?modalidade=locacao");
	await expect(documentoBase()).toBeVisible();
	await expect(formato()).toBeHidden();
	await expect(documentoBase().getByRole("option", { name: "Autorização de venda" })).toHaveCount(
		0,
	);
	await documentoBase().selectOption("ficha_locacao");
	await expect(formato()).toBeVisible();
	expect(await baixar()).toBe("Ficha de cadastro de locação.docx");
	await formato().selectOption("pdf");
	expect(await baixar()).toBe("Ficha de cadastro de locação.pdf");
	await page.goto("/contratos?modalidade=venda");
	await expect(documentoBase().getByRole("option", { name: "Ficha cadastral" })).toHaveCount(0);
	await documentoBase().selectOption("autorizacao_venda");
	expect(await baixar()).toBe("Autorização de venda.docx");
	await formato().selectOption("pdf");
	expect(await baixar()).toBe("Autorização de venda.pdf");
	await expectAccessible(page);
});

test("contrato externo de temporada: anexa o PDF e aparece na lista com o PDF para visualizar", async ({
	page,
	api,
}) => {
	const gerente = await api.como("gerente");
	const imovel = checked(
		await gerente.post(
			"/api/imoveis",
			buildProperty({ tipo_imovel: "casa", finalidade: "temporada" }),
		),
		201,
		propertyCreatedResponse,
	).dados;
	const hospede = await pessoa(gerente, { sexo: "feminino" });
	const dona = await pessoa(gerente, { sexo: "masculino" });
	const titulo = `Temporada de verão E2E ${faker.string.alphanumeric(6)}`;
	await entrar(page, "gerente");
	await page.goto("/contratos?modalidade=temporada");
	await expect(page.getByRole("link", { name: "+ Novo contrato" })).toBeHidden();
	await page.getByRole("link", { name: "+ Contrato externo" }).click();
	await expectAccessible(page);

	await page.getByRole("textbox", { name: "Título" }).fill(titulo);
	await page.getByRole("button", { name: /^Imóvel: / }).click();
	await page
		.getByRole("combobox", { name: "Pesquisar Imóvel" })
		.fill(imovel.codigo_referencia ?? "");
	await page.getByRole("option", { name: new RegExp(imovel.codigo_referencia ?? "") }).click();
	for (const [rotulo, contato] of [
		["proprietários", dona],
		["inquilinos", hospede],
	] as const) {
		await page.getByRole("button", { name: `Adicionar ${rotulo}` }).click();
		await page.getByRole("combobox", { name: /Pesquisar/ }).fill(contato.nome);
		await page.getByRole("option", { name: contato.nome, exact: true }).click();
		await expect(page.getByText(contato.nome)).toBeVisible();
	}
	await page.getByRole("textbox", { name: "Valor" }).fill("90000");
	await page.getByRole("textbox", { name: "Data de início" }).fill("20/12/2026");
	await page.getByRole("textbox", { name: "Data de fim" }).fill("05/01/2027");
	await page.getByLabel("Selecionar contrato (PDF ou Word)").setInputFiles({
		name: "temporada.pdf",
		mimeType: "application/pdf",
		buffer: Buffer.from("%PDF-1.4\n%%EOF\n"),
	});
	await page.getByRole("button", { name: "Salvar contrato" }).click();

	await expect(page.getByRole("heading", { name: "Contratos · Temporada" })).toBeVisible();
	await page.getByRole("button").filter({ hasText: hospede.nome }).click();
	const linha = page.locator(".crm-agreement-detail");
	await expect(linha).toContainText("Externo");
	await expect(linha).toContainText("R$ 900,00");
	await expect(linha.getByRole("link", { name: /^Visualizar PDF/ })).toBeVisible();
	await expectAccessible(page);
});

test("administração de locação aparece no painel em desktop e celular", async ({
	page,
	api,
}, testInfo) => {
	const gerente = await api.como("gerente");
	const imovel = checked(
		await gerente.post(
			"/api/imoveis",
			buildProperty({ tipo_imovel: "casa", finalidade: "aluguel" }),
		),
		201,
		propertyCreatedResponse,
	).dados;
	const dono = await pessoa(gerente, {
		sexo: "feminino",
		nacionalidade: "Brasileira",
		dados_bancarios: {
			banco: "Banco QA",
			agencia: "001",
			conta: "123-4",
			tipo: "corrente",
			titular: "Titular QA",
			documento: cpf(),
		},
	});
	const inquilino = await pessoa(gerente, { sexo: "masculino" });
	const titulo = `Administração visual QA ${faker.string.alphanumeric(6)}`;
	const dados = {
		modalidade: "locacao",
		externo: true,
		com_administracao: true,
		imovel_id: imovel.id,
		titulo,
		locadores: [{ contato_id: dono.id, nome: dono.nome, tipo_pessoa: "fisica" }],
		locatarios: [{ contato_id: inquilino.id, nome: inquilino.nome, tipo_pessoa: "fisica" }],
		aluguel: "1500.00",
		inicio: "2026-10-16",
		fim: "2027-10-16",
	};
	const contrato = checked(
		await gerente.post("/api/contratos", { dados }),
		201,
		agreementWriteResponse,
	).dados;
	await entrar(page, "gerente");
	await page.goto("/contratos?modalidade=locacao");
	await page.getByLabel("Visualizar fora do mês").check();
	await page.getByRole("button").filter({ hasText: inquilino.nome }).click();
	const linha = page.locator(".crm-agreement-detail");
	await expect(
		linha.getByRole("link", { name: `Visualizar administração de ${titulo}` }),
	).toHaveAttribute("href", `/contratos/${contrato.id}/visualizar?tipo=administracao`);
	await expect(
		linha.getByRole("button", { name: `Download Word da administração de ${titulo}` }),
	).toBeVisible();
	const cabecalho = linha.locator(".crm-agreement-hero");
	await expect(cabecalho.getByRole("link", { name: "Editar Administração visual QA" })).toHaveText(
		"Editar ✎",
	);
	await expect(
		cabecalho.getByRole("button", { name: "Excluir Administração visual QA" }),
	).toBeVisible();
	await expect(linha.getByText("Dias restantes", { exact: true })).toBeVisible();
	for (const width of [1280, 390]) {
		await page.setViewportSize({ width, height: 900 });
		await page.screenshot({
			path: testInfo.outputPath(`contratos-${String(width)}.png`),
			fullPage: true,
		});
		await expect(linha.getByRole("button", { name: `Excluir ${titulo}` })).toBeVisible();
	}
});

test("formulário de contrato: rótulos e campos da mesma linha ficam alinhados", async ({
	page,
}) => {
	await entrar(page, "administrador");
	await page.goto("/contratos/novo");
	await expect(page.getByLabel("Dia de pagamento")).toBeVisible();
	const desalinhados = await page
		.locator(".crm-contract-form .crm-form-grid")
		.evaluateAll((grades) =>
			grades.flatMap((grade) => {
				const celulas = Array.from(grade.querySelectorAll(":scope > *")).flatMap((celula) => {
					const campo = celula.querySelector(
						"input:not([type=hidden]), select, .crm-search-select > button",
					);
					const rotulo =
						celula.matches("label") ? celula : celula.querySelector("label, .crm-select-label");
					if (!campo || !rotulo) return [];
					const caixa = campo.getBoundingClientRect();
					return [
						{
							nome: rotulo.textContent.trim().slice(0, 25),
							linha: Math.round(celula.getBoundingClientRect().top),
							medidas: [caixa.top, caixa.height].map(Math.round).join("/"),
							fonte: getComputedStyle(rotulo).fontSize,
						},
					];
				});
				return celulas.flatMap((celula) => {
					const primeira = celulas.find((outra) => outra.linha === celula.linha) ?? celula;
					return primeira.medidas === celula.medidas && primeira.fonte === celula.fonte ?
							[]
						:	[
								`${celula.nome}: ${celula.medidas} ${celula.fonte}; ${primeira.nome}: ${primeira.medidas} ${primeira.fonte}`,
							];
				});
			}),
		);
	expect(desalinhados).toEqual([]);
	const tamanho = (texto: string) =>
		page
			.getByText(texto, { exact: true })
			.evaluate((elemento) => getComputedStyle(elemento).fontSize);
	const referencia = await tamanho("Dia de pagamento");
	for (const titulo of ["Proprietários / locadores", "Inquilinos / locatários", "Testemunhas"])
		expect(await tamanho(titulo), titulo).toBe(referencia);
});

test("contrato externo não avisa sobre o índice: o CRM não gera o documento dele", async ({
	page,
}) => {
	await entrar(page, "gerente");
	await page.goto("/contratos/novo?modalidade=locacao&externo=1");
	const indice = page.getByRole("combobox", { name: /^Índice de reajuste/ });
	await indice.selectOption("Todos");
	await expect(indice).toHaveAccessibleDescription("");
});
