import {
	contactWriteResponse,
	registrationLinkCreatedResponse,
	VERSAO_DO_TERMO,
} from "@crm/shared";
import { buildDocumentPdf, checked, cpf, faker, phone, presente } from "@crm/testing";

import { entrar, expect, expectAccessible, navegadorDoCliente, test } from "../fixtures";

test("o cliente preenche a ficha pelo link e a gestão aprova o envio", async ({
	browser,
	page,
	api,
}) => {
	const gerente = await api.como("gerente");
	const link = checked(
		await gerente.post("/api/cadastro/links", { papel: "locatario", modalidade: "caucao" }),
		201,
		registrationLinkCreatedResponse,
	).dados;
	const nome = `Locatário ${faker.string.alpha(8)} Teste`;

	// O cliente não tem conta: abre o link num navegador sem sessão.
	const cliente = await navegadorDoCliente(browser);
	const publica = await cliente.newPage();
	await publica.goto(link.url);
	await expect(publica.getByRole("heading", { name: "Ficha cadastral" })).toBeVisible();
	await expectAccessible(publica);
	await publica.getByLabel("Nome completo").fill(nome);
	await publica.getByLabel("CPF", { exact: true }).fill(cpf());
	await publica.getByLabel("RG ou CNH").fill(faker.string.numeric(8));
	await publica.getByLabel("Sexo").selectOption("feminino");
	await publica.getByRole("button", { name: /^Nacionalidade/ }).click();
	await publica.getByRole("option", { name: "Brasileira" }).click();
	await publica.getByLabel("Estado civil").selectOption("Solteiro(a)");
	await publica.getByLabel("Profissão").fill("Professora");
	await publica.getByLabel("Telefone").fill(phone());
	await publica
		.getByLabel("E-mail")
		.fill(`ficha-${faker.string.alphanumeric(8).toLowerCase()}@example.com`);
	await publica.getByLabel("CEP").fill("58000-000");
	await publica.getByLabel("Rua").fill("Rua de Teste");
	await publica.getByLabel("Número").fill("10");
	await publica.getByLabel("Bairro").fill("Centro");
	await publica.getByLabel("Cidade").fill("João Pessoa");
	await publica.getByLabel("Estado (UF)").fill("PB");
	for (const rotulo of [
		"Identidade ou CNH",
		"Comprovante de residência",
		"Declaração de imposto",
	]) {
		await publica.getByLabel(rotulo).setInputFiles({
			name: "documento.pdf",
			mimeType: "application/pdf",
			buffer: Buffer.from(buildDocumentPdf()),
		});
		await expect(publica.getByText("Enviado: documento.pdf").first()).toBeVisible();
	}
	// O termo aparece inteiro e não vem aceito; sem ele, a ficha não é enviada.
	const termo = publica.getByRole("checkbox", { name: "Li e aceito o termo acima" });
	await expect(publica.getByText(/Declaro serem verdadeiros os dados acima/)).toBeVisible();
	await expect(publica.getByText(/Lei Geral de Proteção de Dados/)).toBeVisible();
	await expect(termo).not.toBeChecked();
	await publica.getByRole("button", { name: "Enviar cadastro" }).click();
	await expect(publica.getByText("Leia e aceite o termo para enviar.")).toBeVisible();
	await expect(termo).toBeFocused();
	await expectAccessible(publica);
	await termo.check();
	await publica.getByRole("button", { name: "Enviar cadastro" }).click();
	await expect(publica.getByRole("heading", { name: "Cadastro enviado" })).toBeVisible();
	await expectAccessible(publica);
	await cliente.close();

	// A gestão vê o envio e o aprova; o contato nasce com o nome da ficha.
	await entrar(page, "gerente");
	await page.goto("/cadastro");
	const envio = page.getByRole("article").filter({ hasText: nome });
	await expect(envio).toBeVisible();
	await expect(envio.getByText("Termo aceito no envio (versão 1)")).toBeVisible();
	await envio.getByRole("button", { name: "Aprovar" }).click();
	await expect(
		page.getByRole("article").filter({ hasText: nome }).getByText("Aprovado"),
	).toBeVisible();
	await page.goto(`/contatos?busca=${encodeURIComponent(nome)}`);
	await expect(page.getByRole("button", { name: presente(nome), exact: true })).toBeVisible();
});

test("enviar a ficha vazia mostra os erros junto dos campos e leva o foco ao primeiro", async ({
	browser,
	api,
}) => {
	const gerente = await api.como("gerente");
	const link = checked(
		await gerente.post("/api/cadastro/links", { papel: "locatario", modalidade: "caucao" }),
		201,
		registrationLinkCreatedResponse,
	).dados;
	const cliente = await navegadorDoCliente(browser);
	const publica = await cliente.newPage();
	await publica.goto(link.url);
	await expect(publica.getByRole("heading", { level: 1, name: "Ficha cadastral" })).toBeVisible();
	await expect(publica.getByText("PDF, JPEG, PNG ou WebP, de até 10 MB")).toBeVisible();
	await expect(publica.getByText(/até \d{2}\/\d{2}\/\d{4}\./)).toBeVisible();
	await publica.getByLabel("Estado civil").selectOption("Casado(a)");
	await expect(publica.getByRole("group", { name: /Dados do cônjuge/ })).toBeVisible();
	await expect(publica.getByLabel("Certidão de casamento")).toBeAttached();
	await publica.getByRole("button", { name: "Enviar cadastro" }).click();
	await expect(publica.getByRole("alert").first()).toBeVisible();
	await expect(publica.getByLabel("Nome completo").first()).toBeFocused();
	await expectAccessible(publica);
	await cliente.close();
});

test("um link revogado mostra que está indisponível", async ({ browser, api }) => {
	const gerente = await api.como("gerente");
	const link = checked(
		await gerente.post("/api/cadastro/links", { papel: "locatario", modalidade: "fiador" }),
		201,
		registrationLinkCreatedResponse,
	).dados;
	expect((await gerente.delete(`/api/cadastro/links/${link.id}`)).status).toBe(200);
	const cliente = await navegadorDoCliente(browser);
	const publica = await cliente.newPage();
	await publica.goto(link.url);
	await expect(publica.getByRole("heading", { name: "Link indisponível" })).toBeVisible();
	await expectAccessible(publica);
	await cliente.close();
});

test("a ficha confere RG, profissão, nacionalidade e e-mail durante o preenchimento", async ({
	browser,
	api,
}) => {
	const gerente = await api.como("gerente");
	const link = checked(
		await gerente.post("/api/cadastro/links", { papel: "locatario", modalidade: "caucao" }),
		201,
		registrationLinkCreatedResponse,
	).dados;
	const cliente = await navegadorDoCliente(browser);
	const publica = await cliente.newPage();
	await publica.goto(link.url);

	const documento = publica.getByLabel("RG ou CNH");
	await documento.fill("MG-12.345.678x");
	await expect(documento).toHaveValue("12345678X");
	await documento.fill("123");
	await documento.blur();
	await expect(publica.getByText("Informe um RG ou CNH só com números")).toBeVisible();
	await documento.fill("1234567");
	await documento.blur();
	await expect(publica.getByText("Informe um RG ou CNH só com números")).toBeHidden();

	const profissao = publica.getByLabel("Profissão");
	await profissao.fill("Professora 2");
	await expect(profissao).toHaveValue("Professora ");

	const email = publica.getByLabel("E-mail");
	await email.fill("ana@exemplo");
	await email.blur();
	await expect(publica.getByText("Informe um e-mail válido.")).toBeVisible();
	// A conferência avisa sem puxar o foco de volta para o campo.
	await expect(email).not.toBeFocused();

	// A nacionalidade segue o sexo informado, como no contato.
	await publica.getByRole("button", { name: /^Nacionalidade/ }).click();
	await publica.getByRole("option", { name: "Brasileiro" }).click();
	await publica.getByLabel("Sexo").selectOption("feminino");
	await expect(publica.getByRole("button", { name: "Nacionalidade: Brasileira" })).toBeVisible();
	await expectAccessible(publica);
	await cliente.close();
});

test("a lista de links só mostra o prazo dos abertos, e o botão de criar fica afastado do campo", async ({
	page,
	api,
}) => {
	const corretor = await api.como("corretor");
	const criar = async (modalidade: string) =>
		checked(
			await corretor.post("/api/cadastro/links", { papel: "locatario", modalidade }),
			201,
			registrationLinkCreatedResponse,
		).dados;
	const revogado = await criar("caucao");
	await criar("fianca_aluguel");
	expect((await corretor.delete(`/api/cadastro/links/${revogado.id}`)).status).toBe(200);

	await entrar(page, "corretor");
	await page.goto("/cadastro");
	const itens = page.getByRole("listitem");
	const linhaRevogada = itens
		.filter({ hasText: "(caução)" })
		.filter({ hasText: "Revogado" })
		.first();
	await expect(linhaRevogada).toBeVisible();
	await expect(linhaRevogada).not.toContainText("expira");
	await expect(
		itens
			.filter({ hasText: "(fiança de aluguel)" })
			.filter({ hasText: "Em preenchimento" })
			.first(),
	).toContainText(/expira em \d{2}\/\d{2}\/\d{4}/);

	const campo = await page.getByLabel("Garantia do locatário").boundingBox();
	const botao = await page.getByRole("button", { name: "Criar link" }).boundingBox();
	expect((botao?.y ?? 0) - ((campo?.y ?? 0) + (campo?.height ?? 0))).toBeGreaterThanOrEqual(12);
});

test("o CEP preenche o endereço da ficha, e sem a consulta o cliente digita", async ({
	browser,
	api,
}) => {
	const gerente = await api.como("gerente");
	const link = checked(
		await gerente.post("/api/cadastro/links", { papel: "locatario", modalidade: "caucao" }),
		201,
		registrationLinkCreatedResponse,
	).dados;
	const cliente = await navegadorDoCliente(browser);
	await cliente.route("https://viacep.com.br/ws/58039000/json/", (rota) =>
		rota.fulfill({
			json: {
				logradouro: "Avenida de Teste",
				bairro: "Tambaú",
				localidade: "João Pessoa",
				uf: "PB",
			},
		}),
	);
	await cliente.route("https://viacep.com.br/ws/99999999/json/", (rota) =>
		rota.fulfill({ json: { erro: "true" } }),
	);
	const publica = await cliente.newPage();
	await publica.goto(link.url);
	const cep = publica.getByLabel("CEP");
	await publica.getByLabel("Número").fill("10");
	await cep.fill("58039000");
	await expect(cep).toHaveValue("58039-000");
	await expect(publica.getByLabel("Rua")).toHaveValue("Avenida de Teste");
	await expect(publica.getByLabel("Bairro")).toHaveValue("Tambaú");
	await expect(publica.getByLabel("Cidade")).toHaveValue("João Pessoa");
	await expect(publica.getByLabel("Estado (UF)")).toHaveValue("PB");
	await expect(publica.getByLabel("Número")).toHaveValue("10");
	await expect(publica.getByText("Endereço preenchido pelo CEP. Confira os dados.")).toBeVisible();

	// CEP que não existe: o que já está escrito fica, e o aviso manda preencher à mão.
	await cep.fill("99999999");
	await expect(publica.getByText("CEP não encontrado. Preencha manualmente.")).toBeVisible();
	await expect(publica.getByLabel("Rua")).toHaveValue("Avenida de Teste");

	// Serviço fora do ar (a rede externa está bloqueada).
	await cep.fill("58000000");
	await expect(publica.getByText("Consulta indisponível. Preencha manualmente.")).toBeVisible();
	await publica.getByLabel("Rua").fill("Rua Digitada");
	await expect(publica.getByLabel("Rua")).toHaveValue("Rua Digitada");
	await expectAccessible(publica);
	await cliente.close();
});

test("a equipe cria e copia links pelo contato, também depois de recarregar a página", async ({
	browser,
	context,
	page,
	api,
}) => {
	await context.grantPermissions(["clipboard-read", "clipboard-write"]);
	const corretor = await api.como("corretor");
	const contato = checked(
		await corretor.post("/api/contatos", {
			nome: `Contato ${faker.string.alpha(8)} Teste`,
			telefone: phone(),
		}),
		201,
		contactWriteResponse,
	).dados;
	await entrar(page, "corretor");
	await page.goto(`/contatos/${contato.id}`);
	const secao = page.getByRole("region", { name: "Ficha cadastral" });
	await expect(secao.getByText("Nenhum link criado ainda.")).toBeVisible();
	await secao.getByLabel("Garantia do locatário").selectOption("caucao");
	const criar = secao.getByRole("button", { name: "Criar link para este contato" });
	const caixaDoCampo = await secao.getByLabel("Garantia do locatário").boundingBox();
	const caixaDoBotao = await criar.boundingBox();
	expect(
		(caixaDoBotao?.y ?? 0) - ((caixaDoCampo?.y ?? 0) + (caixaDoCampo?.height ?? 0)),
	).toBeGreaterThanOrEqual(12);
	await criar.click();
	await expect(secao.getByRole("listitem")).toHaveCount(1);
	await secao.getByRole("button", { name: "Criar link do fiador" }).click();
	await expect(secao.getByRole("listitem")).toHaveCount(2);

	await page.reload();
	const ficha = secao.getByRole("listitem").filter({ hasText: "(caução)" });
	await ficha.getByRole("button", { name: "Copiar link" }).click();
	await expect(ficha.getByRole("button", { name: "Copiado" })).toBeVisible();
	const endereco = await page.evaluate(() => navigator.clipboard.readText());
	await expectAccessible(page);

	// O cliente vê só para quem é a ficha.
	const cliente = await navegadorDoCliente(browser);
	const publica = await cliente.newPage();
	await publica.goto(endereco);
	await expect(publica.getByText(`Ficha de ${contato.nome}`)).toBeVisible();
	await expect(publica.getByLabel("Nome completo")).toHaveValue("");
	await cliente.close();

	// O mesmo link se copia também em Cadastro; revogado, some o botão.
	await page.goto("/cadastro");
	const linha = page
		.getByRole("listitem")
		.filter({ hasText: contato.nome })
		.filter({ hasText: "(caução)" });
	await expect(linha.getByRole("button", { name: "Copiar link" })).toBeVisible();
	page.once("dialog", (aviso) => void aviso.accept());
	await linha.getByRole("button", { name: "Revogar" }).click();
	await expect(linha).toContainText("Revogado");
	await expect(linha.getByRole("button", { name: "Copiar link" })).toBeHidden();
});

test("a ficha de um contato é aprovada só pela gestão e completa o próprio contato", async ({
	page,
	api,
}) => {
	const corretor = await api.como("corretor");
	const nome = `Contato ${faker.string.alpha(8)} Teste`;
	const contato = checked(
		await corretor.post("/api/contatos", { nome, telefone: phone() }),
		201,
		contactWriteResponse,
	).dados;
	const { url } = checked(
		await corretor.post("/api/cadastro/links", {
			papel: "locatario",
			modalidade: "caucao",
			contato_id: contato.id,
		}),
		201,
		registrationLinkCreatedResponse,
	).dados;
	const rota = `/api/publico/cadastros/${presente(url.split("/").at(-1))}`;
	expect(
		(
			await corretor.put(rota, {
				dados: {
					nome,
					cpf: cpf(),
					rg: faker.string.numeric(8),
					sexo: "feminino",
					nacionalidade: "Brasileira",
					estado_civil: "Solteiro(a)",
					profissao: "Professora",
					telefone: contato.telefone,
					email: `ficha-${faker.string.alphanumeric(8).toLowerCase()}@example.com`,
					endereco: {
						cep: "58000-000",
						logradouro: "Rua de Teste",
						numero: "10",
						bairro: "Centro",
						cidade: "João Pessoa",
						estado: "PB",
					},
				},
			})
		).status,
	).toBe(200);
	for (const tipo of ["identidade", "residencia", "renda_ir"])
		expect(
			(
				await corretor.request("POST", `${rota}/documentos/principal/${tipo}`, {
					body: buildDocumentPdf(),
					contentType: "application/pdf",
					headers: { "X-File-Name": `${tipo}.pdf` },
				})
			).status,
		).toBe(201);
	expect((await corretor.post(`${rota}/enviar`, { termo_versao: VERSAO_DO_TERMO })).status).toBe(
		200,
	);

	await entrar(page, "corretor");
	await page.goto("/cadastro");
	const envio = page.getByRole("article").filter({ hasText: nome });
	await expect(envio.getByText("A gestão aprova a ficha de um contato existente.")).toBeVisible();
	await expect(envio.getByRole("button", { name: "Aprovar" })).toBeHidden();

	await page.context().clearCookies();
	await entrar(page, "gerente");
	await page.goto("/cadastro");
	await expect(envio.getByRole("link", { name: nome })).toHaveAttribute(
		"href",
		`/contatos/${contato.id}`,
	);
	await envio.getByRole("button", { name: "Aprovar" }).click();
	await expect(envio.getByText("Aprovado")).toBeVisible();
	await page.goto(`/contatos/${contato.id}`);
	await expect(page.getByText("Professora")).toBeVisible();
});
