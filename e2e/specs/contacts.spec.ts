import {
	acknowledgement,
	contactDetailResponse,
	contactSpouseResponse,
	contactWriteResponse,
	propertyCreatedResponse,
} from "@crm/shared";
import {
	buildContact,
	buildDocumentPdf,
	buildProperty,
	checked,
	cnpj,
	cpf,
	faker,
	phone,
	png,
	presente,
} from "@crm/testing";

import { entrar, expect, test } from "../fixtures";

import type { Locator } from "@playwright/test";

test("nacionalidade permite escolher uma sugestão ou escrever outra e acompanha o sexo", async ({
	page,
	api,
}) => {
	await entrar(page, "gerente");
	await page.goto("/contatos/novo");
	const nacionalidade = page.getByRole("button", { name: /^Nacionalidade:/ });
	await expect(nacionalidade).toContainText("Selecione");
	await page.getByLabel("Sexo").selectOption("feminino");
	await expect(nacionalidade).toContainText("Brasileira");
	await nacionalidade.click();
	await page.getByRole("combobox", { name: "Pesquisar Nacionalidade" }).fill("portug");
	await page.getByRole("option", { name: "Portuguesa", exact: true }).click();
	await expect(nacionalidade).toContainText("Portuguesa");
	await nacionalidade.click();
	await page.getByRole("combobox", { name: "Pesquisar Nacionalidade" }).fill("islandesa");
	await page.getByRole("option", { name: 'Usar "islandesa"' }).click();
	await expect(nacionalidade).toContainText("Islandesa");
	await page.getByLabel("Nome completo").fill(buildContact().nome);
	await page.getByLabel("DDD e número").fill(phone());
	await page.getByRole("button", { name: "Salvar contato" }).click();
	await expect(page).toHaveURL(/\/contatos\/[0-9a-f-]{36}$/);
	const contatoId = new URL(page.url()).pathname.split("/").at(-1) ?? "";
	const gerente = await api.como("gerente");
	const contato = checked(
		await gerente.get(`/api/contatos/${contatoId}`),
		200,
		contactDetailResponse,
	).dados;
	expect(contato.nacionalidade).toBe("Islandesa");
	await page.getByRole("button", { name: "Editar contato" }).click();
	await expect(page.getByRole("button", { name: /^Nacionalidade:/ })).toContainText("Islandesa");
});

test("a lista de contatos encontra pelo CPF, com ou sem pontuação", async ({ page, api }) => {
	const digitos = cpf();
	const gerente = await api.como("gerente");
	const contato = checked(
		await gerente.post("/api/contatos", {
			nome: buildContact({ tipo_pessoa: "fisica" }).nome,
			cpf: `${digitos.slice(0, 3)}.${digitos.slice(3, 6)}.${digitos.slice(6, 9)}-${digitos.slice(9)}`,
		}),
		201,
		contactWriteResponse,
	).dados;
	await entrar(page, "gerente");
	await page.goto("/contatos");
	const busca = page.getByRole("searchbox", { name: "Buscar contato" });
	await expect(busca).toHaveAttribute("placeholder", /CPF/);
	await busca.fill(digitos);
	await page.getByRole("button", { name: "Filtrar" }).click();
	await expect(page.getByRole("heading", { level: 2, name: contato.nome })).toBeVisible();
});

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
	await page.getByLabel("Nome completo").fill(contato.nome);
	const telefone = presente(contato.telefone ?? undefined, "telefone");
	await page.getByLabel("DDD e número").fill(telefone);
	await page.getByLabel("E-mail", { exact: true }).fill(contato.email ?? "");
	await page.getByLabel("CPF", { exact: true }).fill(cpf());
	await page.getByRole("button", { name: "Salvar contato" }).click();
	await expect(page).toHaveURL(/\/contatos\/[0-9a-f-]{36}$/);
	await expect(page.getByRole("heading", { level: 1, name: contato.nome })).toBeVisible();
	await expect(page.getByText(`+55 ${telefone}`)).toBeVisible();

	// Edição.
	const novoNome = `${contato.nome} Revisado`;
	await page.getByRole("button", { name: "Editar contato" }).click();
	await expect(page.getByRole("heading", { level: 1, name: "Editar contato" })).toBeVisible();
	await page.getByLabel("Nome completo").fill(novoNome);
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

test("cadastro completo: foto enquadrada, endereço, banco, Pix, documentos e privacidade", async ({
	page,
	api,
}) => {
	const nome = buildContact({ tipo_pessoa: "fisica" }).nome;
	await entrar(page, "gerente");
	await page.goto("/contatos/novo");

	// Foto: o enquadramento abre num diálogo e só é enviado ao salvar.
	await page.getByLabel("Foto do contato").setInputFiles({
		name: "rosto.png",
		mimeType: "image/png",
		buffer: Buffer.from(png({ width: 300, height: 400 })),
	});
	const enquadrar = page.getByRole("dialog", { name: "Centralizar foto" });
	await expect(enquadrar).toBeVisible();
	await enquadrar.getByRole("button", { name: "Usar foto" }).click();
	await expect(enquadrar).toBeHidden();
	await expect(page.getByRole("img", { name: "Foto do contato" })).toBeVisible();

	await page.getByLabel("Nome completo").fill(nome);
	await page.getByLabel("Sexo").selectOption("feminino");
	await page.getByLabel("CPF", { exact: true }).fill(cpf());
	const [celular, outro] = [phone(), phone()];
	await page.getByLabel("DDD e número").fill(celular);
	await page.getByRole("button", { name: "Adicionar telefone" }).click();
	await page.getByLabel("DDD e número").nth(1).fill(outro);

	await page.getByText("Endereço", { exact: true }).click();
	await page.getByRole("combobox", { name: "Logradouro e número" }).fill("Rua das Flores, 120");
	await page.getByLabel("Cidade").fill("João Pessoa");
	await page.getByLabel("Bairro").fill("Tambaú");
	await page.getByLabel("UF").fill("pb");

	await page.getByText("Conta bancária", { exact: true }).click();
	await page.getByRole("button", { name: "Banco" }).click();
	await page.getByRole("combobox", { name: "Pesquisar Banco" }).fill("banco do brasil s.a");
	await page.getByRole("option", { name: "001 - Banco do Brasil S.A." }).click();
	await page.getByLabel("Agência").fill("1234");
	await page.getByLabel("Conta e dígito").fill("123456");
	await page.getByLabel("Conta e dígito").blur();
	await expect(page.getByLabel("Conta e dígito")).toHaveValue("12345-6");

	// A seção da chave Pix (o método de repasse também tem a opção "Pix").
	await page.locator("summary").getByText("Pix", { exact: true }).click();
	await page.getByLabel("Tipo de chave").selectOption("email");
	await page.getByLabel("Chave Pix").fill("pix.contato@teste.example");

	// Documentos escolhidos antes de existir o contato são enviados ao salvar.
	await page.getByLabel("Categoria").selectOption("renda");
	await page.getByLabel("Adicionar Documento").setInputFiles({
		name: "renda.pdf",
		mimeType: "application/pdf",
		buffer: Buffer.from(buildDocumentPdf()),
	});
	await expect(page.getByText("renda.pdf")).toBeVisible();

	await page.getByRole("switch", { name: "Contato privado" }).check();
	await page.getByRole("button", { name: "Salvar contato" }).click();
	await expect(page).toHaveURL(/\/contatos\/[0-9a-f-]{36}$/);
	await expect(page.getByRole("heading", { level: 1, name: nome })).toBeVisible();
	await expect(page.getByRole("img", { name: "Foto do contato" })).toBeVisible();
	const informacoes = page.getByRole("region", { name: "Informações do contato" });
	for (const texto of ["Feminino", "Privado", `+55 ${outro}`, "Rua das Flores"])
		await expect(informacoes.getByText(texto, { exact: false })).toBeVisible();
	await page.getByText("Documentos", { exact: true }).click();
	await expect(page.getByText("Comprovante de renda")).toBeVisible();
	await expect(page.getByText("renda.pdf")).toBeVisible();

	const id = presente(/\/contatos\/([0-9a-f-]{36})$/.exec(page.url())?.[1], "id do contato");
	const salvo = checked(
		await (await api.como("gerente")).get(`/api/contatos/${id}`),
		200,
		contactDetailResponse,
	).dados;
	expect(salvo).toMatchObject({
		sexo: "feminino",
		privado: true,
		tem_foto: true,
		telefone: `+55${celular.replaceAll(/\D/g, "")}`,
		endereco: { logradouro: "Rua das Flores", numero: "120", cidade: "João Pessoa", estado: "PB" },
		dados_bancarios: {
			banco: "001 - Banco do Brasil S.A.",
			agencia: "1234",
			conta: "12345-6",
			tipo: "corrente",
			pix_tipo: "email",
			pix: "pix.contato@teste.example",
		},
	});
	expect(salvo.telefones).toHaveLength(2);
});

test("edição: vínculo pessoal recíproco e documentos anexados e excluídos", async ({
	page,
	api,
}) => {
	const gerente = await api.como("gerente");
	const criar = async (nome: string) =>
		checked(await gerente.post("/api/contatos", { nome }), 201, contactWriteResponse).dados;
	const pessoa = await criar(buildContact({ tipo_pessoa: "fisica" }).nome);
	const parente = await criar(buildContact({ tipo_pessoa: "fisica" }).nome);

	await entrar(page, "gerente");
	await page.goto(`/contatos/${pessoa.id}`);
	await page.getByRole("button", { name: "Editar contato" }).click();

	await page.getByLabel("Este contato é").selectOption("irma");
	await page.getByLabel("Buscar pessoa ou empresa").fill(parente.nome);
	await page.getByLabel("Vincular com").selectOption({ label: parente.nome });
	await page.getByRole("button", { name: "Adicionar vínculo" }).click();
	await expect(page.getByText(`Este contato é irmã de ${parente.nome}`)).toBeVisible();

	await page.getByText("Documentos", { exact: true }).click();
	await page.getByLabel("Categoria").selectOption("identidade");
	await page.getByLabel("Adicionar Documento").setInputFiles({
		name: "rg.png",
		mimeType: "image/png",
		buffer: Buffer.from(png()),
	});
	await page.getByRole("button", { name: "Anexar documento" }).click();
	await expect(page.getByText("rg.png")).toBeVisible();
	await page.getByRole("button", { name: "Salvar contato" }).click();
	await expect(page.getByRole("heading", { level: 1, name: pessoa.nome })).toBeVisible();

	await page.getByText("Documentos", { exact: true }).click();
	await expect(page.getByRole("link", { name: "Visualizar ↗" })).toHaveAttribute(
		"href",
		/\/api\/contatos\/.+\/documentos\/.+\?visualizar=1$/,
	);
	page.once("dialog", (dialogo) => void dialogo.accept());
	await page.getByRole("button", { name: "Excluir" }).click();
	await expect(page.getByText("Nenhum documento anexado.")).toBeVisible();

	await page.goto(`/contatos/${parente.id}`);
	await expect(page.getByText(`${pessoa.nome} é irmã deste contato`)).toBeVisible();
});

test("editor: o cônjuge é selecionado entre pessoas físicas livres ou cadastrado na hora", async ({
	page,
	api,
}) => {
	const gerente = await api.como("gerente");
	const criar = async (corpo: Record<string, unknown>) =>
		checked(await gerente.post("/api/contatos", corpo), 201, contactWriteResponse).dados;
	const pessoa = await criar({ nome: buildContact({ tipo_pessoa: "fisica" }).nome });
	// The test looks these three up by name: unique names, so no other contact shares them.
	const unico = faker.string.alphanumeric(6);
	const nomeLivre = buildContact({ tipo_pessoa: "fisica" }).nome;
	const livre = await criar({ nome: `${nomeLivre} ${unico}` });
	const empresa = await criar({
		nome: `${buildContact({ tipo_pessoa: "juridica" }).nome} ${unico}`,
		tipo_pessoa: "juridica",
	});
	const casada = await criar({ nome: `${buildContact({ tipo_pessoa: "fisica" }).nome} ${unico}` });
	const par = await criar({ nome: buildContact({ tipo_pessoa: "fisica" }).nome });
	checked(
		await gerente.post(`/api/contatos/${casada.id}/relacoes`, {
			contato_id: par.id,
			tipo: "conjuge",
		}),
		200,
		acknowledgement,
	);

	await entrar(page, "gerente");
	await page.goto(`/contatos/${pessoa.id}`);
	await page.getByRole("button", { name: "Editar contato" }).click();
	await page.getByLabel("Este contato é").selectOption("conjuge");

	// A seleção oferece só pessoa física sem cônjuge, como nos contratos.
	await page.getByRole("button", { name: /^Selecionar cônjuge cadastrado:/ }).click();
	const busca = page.getByRole("combobox", { name: /^Pesquisar Selecionar cônjuge cadastrado/ });
	await busca.fill(empresa.nome);
	await expect(page.getByRole("option", { name: empresa.nome, exact: true })).toHaveCount(0);
	await busca.fill(casada.nome);
	await expect(page.getByRole("option", { name: casada.nome, exact: true })).toHaveCount(0);
	await busca.fill(livre.nome);
	await page.getByRole("option", { name: livre.nome, exact: true }).click();
	await expect(page.getByText(`Este contato é cônjuge de ${livre.nome}`)).toBeVisible();

	// Com cônjuge, não se oferece outro: a tela diz quem é.
	await page.getByLabel("Este contato é").selectOption("conjuge");
	await expect(page.getByText(/Este contato já tem cônjuge/)).toBeVisible();
	await expect(page.getByRole("button", { name: /^Selecionar cônjuge cadastrado/ })).toHaveCount(0);

	// Cadastrar um cônjuge novo, a partir de quem não tem.
	const solteira = await criar({ nome: buildContact({ tipo_pessoa: "fisica" }).nome });
	await page.goto(`/contatos/${solteira.id}`);
	await page.getByRole("button", { name: "Editar contato" }).click();
	await page.getByLabel("Este contato é").selectOption("conjuge");
	const novoNome = buildContact({ tipo_pessoa: "fisica" }).nome;
	await page.getByLabel("Nome do novo cônjuge").fill(novoNome);
	await page.getByRole("button", { name: "Cadastrar e vincular" }).click();
	await expect(page.getByText(`Este contato é cônjuge de ${novoNome}`)).toBeVisible();
	const vinculo = checked(
		await gerente.get(`/api/contatos/${solteira.id}/conjuges`),
		200,
		contactSpouseResponse,
	).dados;
	expect(vinculo.possui_conjuge).toBe(true);
	const novo = checked(
		await gerente.get(`/api/contatos/${vinculo.conjuge_id ?? ""}`),
		200,
		contactDetailResponse,
	).dados;
	expect(novo).toMatchObject({ nome: novoNome, tipo_pessoa: "fisica" });
});

test("a ficha só aparece depois de atualizada: o que se abre nela após salvar continua aberto", async ({
	page,
	api,
}) => {
	const gerente = await api.como("gerente");
	const { dados: contato } = checked(
		await gerente.post("/api/contatos", { nome: buildContact({ tipo_pessoa: "fisica" }).nome }),
		201,
		contactWriteResponse,
	);
	const nomeNovo = `${contato.nome} Atualizado`;

	await entrar(page, "gerente");
	// `?editar=1` abre no editor, como o atalho da lista de contatos.
	await page.goto(`/contatos/${contato.id}?editar=1`, { waitUntil: "networkidle" });
	await page.getByLabel("Nome completo").fill(nomeNovo);

	// A atualização da página depois de salvar chega com atraso, como numa rede lenta.
	let atualizacoes = 0;
	await page.route(
		(url) => url.pathname === `/contatos/${contato.id}`,
		async (rota) => {
			await new Promise((resolve) => {
				setTimeout(resolve, 2000);
			});
			await rota.continue();
			atualizacoes++;
		},
	);
	await page.getByRole("button", { name: "Salvar contato" }).click();
	const ficha = page.locator("main");
	await expect(ficha.getByRole("heading", { level: 1, name: contato.nome })).toBeVisible();
	await page.getByText("Documentos", { exact: true }).click();
	await expect(page.getByText("Nenhum documento anexado.")).toBeVisible();

	await expect.poll(() => atualizacoes).toBeGreaterThan(0);
	await page.waitForLoadState("networkidle");
	await expect(ficha.getByRole("heading", { level: 1, name: nomeNovo })).toBeVisible();
	await expect(page.getByText("Nenhum documento anexado.")).toBeVisible();
});

test("lista mostra a ficha ao lado e leva à edição", async ({ page, api }) => {
	const contato = checked(
		await (
			await api.como("gerente")
		).post(
			"/api/contatos",
			// Nome único: um nome sorteado pode coincidir com um contato da semente.
			buildContact({
				tipo_pessoa: "fisica",
				nome: `Ficha lateral ${faker.string.alphanumeric(6)}`,
			}),
		),
		201,
		contactWriteResponse,
	).dados;
	await entrar(page, "gerente");
	await page.goto(`/contatos?busca=${encodeURIComponent(contato.nome)}`);
	await expect(page.getByText("Nenhum contato selecionado")).toBeVisible();
	await page.getByRole("button", { name: contato.nome, exact: true }).click();
	const ficha = page.getByRole("region", { name: "Detalhes do contato" });
	await expect(ficha.getByRole("heading", { level: 1, name: contato.nome })).toBeVisible();
	await ficha.getByRole("link", { name: "Editar contato" }).click();
	await expect(page).toHaveURL(new RegExp(`/contatos/${contato.id}\\?editar=1$`));
	await expect(page.getByRole("heading", { level: 1, name: "Editar contato" })).toBeVisible();
	await expect(page.getByLabel("Nome completo")).toHaveValue(contato.nome);
});

test("corretor vê contatos compartilhados e não vê os privados de outros usuários", async ({
	page,
	api,
}) => {
	const gerente = await api.como("gerente");
	// Nomes únicos: a busca é por trecho, e um nome sorteado pode estar contido em outro contato.
	const privado = buildContact({ nome: `Privado ${faker.string.alphanumeric(8)}` });
	expect((await gerente.post("/api/contatos", privado)).status).toBe(201);
	const compartilhado = buildContact({ nome: `Compartilhado ${faker.string.alphanumeric(8)}` });
	expect((await gerente.post("/api/contatos", { ...compartilhado, privado: false })).status).toBe(
		201,
	);
	await entrar(page, "corretor");
	await page.goto("/contatos");
	await page.getByRole("searchbox", { name: "Buscar contato" }).fill(privado.nome);
	await page.getByRole("button", { name: "Filtrar" }).click();
	await expect(page.getByText("0 contato(s) no seu acesso.")).toBeVisible();
	await page.getByRole("searchbox", { name: "Buscar contato" }).fill(compartilhado.nome);
	await page.getByRole("button", { name: "Filtrar" }).click();
	await expect(page.getByText("1 contato(s) no seu acesso.")).toBeVisible();
});

test("a ficha mostra só os campos do tipo de pessoa, com CPF e CNPJ pontuados", async ({
	page,
	api,
}) => {
	const gerente = await api.como("gerente");
	const [documentoPessoa, documentoEmpresa] = [cpf(), cnpj()];
	const criar = async (corpo: Record<string, unknown>) =>
		checked(await gerente.post("/api/contatos", corpo), 201, contactWriteResponse).dados;
	const pessoa = await criar({
		nome: buildContact({ tipo_pessoa: "fisica" }).nome,
		tipo_pessoa: "fisica",
		cpf: documentoPessoa,
	});
	const empresa = await criar({
		nome: buildContact({ tipo_pessoa: "juridica" }).nome,
		tipo_pessoa: "juridica",
		cnpj: documentoEmpresa,
		sexo: "nao_informado",
	});
	await entrar(page, "gerente");
	const informacoes = page.getByRole("region", { name: "Informações do contato" });

	await page.goto(`/contatos/${pessoa.id}`);
	await expect(informacoes.getByRole("term")).toHaveText([
		"Pessoa",
		"Telefone",
		"E-mail",
		"CPF",
		"RG",
		"Nacionalidade",
		"Estado civil",
		"Profissão",
		"Sexo",
		"Telefones adicionais",
		"Endereço",
		"Acesso",
	]);
	await expect(
		informacoes.getByText(
			`${documentoPessoa.slice(0, 3)}.${documentoPessoa.slice(3, 6)}.${documentoPessoa.slice(6, 9)}-${documentoPessoa.slice(9)}`,
			{ exact: true },
		),
	).toBeVisible();

	await page.goto(`/contatos/${empresa.id}`);
	await expect(informacoes.getByRole("term")).toHaveText([
		"Pessoa",
		"Telefone",
		"E-mail",
		"CNPJ",
		"Telefones adicionais",
		"Endereço",
		"Acesso",
	]);
	await expect(
		informacoes.getByText(
			`${documentoEmpresa.slice(0, 2)}.${documentoEmpresa.slice(2, 5)}.${documentoEmpresa.slice(5, 8)}/${documentoEmpresa.slice(8, 12)}-${documentoEmpresa.slice(12)}`,
			{ exact: true },
		),
	).toBeVisible();
	// Campos vazios do próprio tipo continuam ditos como vazios.
	await expect(informacoes.getByText("Não informado", { exact: true })).toHaveCount(4);
});

test("um dado gravado do outro tipo de pessoa continua à vista na ficha", async ({ page, api }) => {
	// A importação marcou como empresa todo contato com CNPJ, mesmo os que também tinham CPF.
	const gerente = await api.como("gerente");
	const documento = cpf();
	const contato = checked(
		await gerente.post("/api/contatos", {
			nome: buildContact({ tipo_pessoa: "juridica" }).nome,
			tipo_pessoa: "juridica",
			cnpj: cnpj(),
			cpf: documento,
			profissao: "Arquiteta",
		}),
		201,
		contactWriteResponse,
	).dados;
	await entrar(page, "gerente");
	await page.goto(`/contatos/${contato.id}`);
	const informacoes = page.getByRole("region", { name: "Informações do contato" });
	await expect(informacoes.getByRole("term")).toHaveText([
		"Pessoa",
		"Telefone",
		"E-mail",
		"CPF",
		"CNPJ",
		"Profissão",
		"Telefones adicionais",
		"Endereço",
		"Acesso",
	]);
	await expect(informacoes.getByText("Arquiteta", { exact: true })).toBeVisible();
});

/**
 * Confere que o nome fica ao lado das iniciais, alinhado à esquerda, com o vínculo abaixo dele.
 *
 * @param ficha - Região que contém o cabeçalho da ficha.
 * @param nome - Nome do contato.
 */
async function conferirCabecalho(ficha: Locator, nome: string): Promise<void> {
	const cabecalho = ficha.locator("header");
	const titulo = cabecalho.getByRole("heading", { level: 1, name: nome });
	await expect(titulo).toBeVisible();
	const iniciais = presente(
		(await cabecalho.getByText(nome.slice(0, 2).toUpperCase(), { exact: true }).boundingBox()) ??
			undefined,
		"caixa das iniciais",
	);
	// A caixa do título ocupa a coluna inteira; o que se vê é onde o texto começa.
	const texto = await titulo.evaluate((elemento) => {
		const intervalo = document.createRange();
		intervalo.selectNodeContents(elemento);
		const { left, bottom } = intervalo.getBoundingClientRect();
		return { left, bottom };
	});
	const vinculo = presente(
		(await cabecalho.getByText("Inquilino", { exact: true }).boundingBox()) ?? undefined,
		"caixa do vínculo",
	);
	const distancia = texto.left - (iniciais.x + iniciais.width);
	expect(distancia).toBeGreaterThanOrEqual(0);
	expect(distancia).toBeLessThanOrEqual(32);
	expect(vinculo.y).toBeGreaterThanOrEqual(texto.bottom);
	expect(Math.abs(vinculo.x - texto.left)).toBeLessThanOrEqual(2);
}

test("cabeçalho da ficha: nome ao lado da foto e vínculos abaixo dele, também ao lado da lista", async ({
	page,
	api,
}) => {
	const gerente = await api.como("gerente");
	const contato = checked(
		await gerente.post("/api/contatos", {
			nome: `Cabeçalho ${faker.string.alphanumeric(6)}`,
		}),
		201,
		contactWriteResponse,
	).dados;
	const imovel = checked(
		await gerente.post("/api/imoveis", buildProperty({ tipo_imovel: "casa", finalidade: "venda" })),
		201,
		propertyCreatedResponse,
	).dados;
	checked(
		await gerente.post(`/api/contatos/${contato.id}/vinculos`, {
			imovel_id: imovel.id,
			papel: "inquilino",
		}),
		200,
		acknowledgement,
	);
	await entrar(page, "gerente");

	await page.goto(`/contatos/${contato.id}`);
	await conferirCabecalho(page.getByRole("main"), contato.nome);
	await page.setViewportSize({ width: 390, height: 844 });
	await conferirCabecalho(page.getByRole("main"), contato.nome);

	await page.setViewportSize({ width: 1280, height: 800 });
	await page.goto(`/contatos?busca=${encodeURIComponent(contato.nome)}`);
	await page.getByRole("button", { name: contato.nome, exact: true }).click();
	await conferirCabecalho(page.getByRole("region", { name: "Detalhes do contato" }), contato.nome);
});
