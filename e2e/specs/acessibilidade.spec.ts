import {
	archiveWriteResponse,
	contactWriteResponse,
	createUserResponse,
	propertyCreatedResponse,
} from "@crm/shared";
import {
	buildArchiveEvent,
	buildContact,
	buildProperty,
	buildUser,
	checked,
	faker,
	png,
} from "@crm/testing";

import { entrar, expect, expectAccessible, test } from "../fixtures";
import { mapaLocal } from "../support/mapa-local";

test.describe("páginas públicas", () => {
	for (const [nome, caminho, titulo] of [
		["login", "/login", "Acesse sua conta"],
		["esqueci a senha", "/esqueci-senha", "Esqueceu sua senha?"],
		["redefinir a senha", "/redefinir-senha", "Crie sua nova senha"],
		["aceitar o convite", "/convite", "Crie sua senha"],
	] as const)
		test(nome, async ({ page }) => {
			await page.goto(caminho);
			await expect(page.getByRole("heading", { name: titulo })).toBeVisible();
			await expectAccessible(page);
		});

	test("site: início, quem somos e página do imóvel", async ({ page, api }) => {
		const gerente = await api.como("gerente");
		const imovel = checked(
			await gerente.post(
				"/api/imoveis",
				buildProperty({ tipo_imovel: "casa", finalidade: "venda", publicado_site: true }),
			),
			201,
			propertyCreatedResponse,
		).dados;
		expect(
			(await gerente.upload(`/api/imoveis/${imovel.id}/fotos`, png(), "image/png")).status,
		).toBe(201);
		await page.goto("/site");
		await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
		await expectAccessible(page);
		await page.goto("/site/quem-somos");
		await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
		await expectAccessible(page);
		await page.goto(`/site/imovel/${imovel.id}`);
		await expect(page.getByRole("heading", { level: 1, name: imovel.titulo ?? "" })).toBeVisible();
		await expectAccessible(page);
	});
});

test("painel do gerente: listagem, formulários, ficha e mídia do imóvel", async ({ page, api }) => {
	const gerente = await api.como("gerente");
	const imovel = checked(
		await gerente.post("/api/imoveis", buildProperty({ tipo_imovel: "casa", finalidade: "venda" })),
		201,
		propertyCreatedResponse,
	).dados;
	expect((await gerente.upload(`/api/imoveis/${imovel.id}/fotos`, png(), "image/png")).status).toBe(
		201,
	);
	await entrar(page, "gerente");
	await expectAccessible(page);

	const paginas: [string, string][] = [
		["/imovel/novo", "Novo imóvel"],
		[`/imovel/${imovel.id}`, imovel.titulo ?? ""],
		[`/imovel/${imovel.id}/editar`, "Editar imóvel"],
		[`/imovel/${imovel.id}/editar?vistoria=1`, "Características para vistoria"],
		[`/imovel/${imovel.id}/midia`, "Editar mídia"],
	];
	for (const [caminho, titulo] of paginas) {
		await page.goto(caminho);
		await expect(page.getByRole("heading", { name: titulo }).first()).toBeVisible();
		await expectAccessible(page);
	}
});

// Separado do imóvel para caber no tempo de um teste.
test("painel do gerente: contatos", async ({ page, api }) => {
	const gerente = await api.como("gerente");
	const contato = checked(
		await gerente.post(
			"/api/contatos",
			// Nome único: um nome sorteado pode coincidir com um contato da semente.
			buildContact({ nome: `Acessibilidade ${faker.string.alphanumeric(6)}` }),
		),
		201,
		contactWriteResponse,
	).dados;
	await entrar(page, "gerente");

	const paginas: [string, string][] = [
		["/contatos", "Contatos"],
		[`/contatos/${contato.id}`, contato.nome],
		[`/contatos/${contato.id}?editar=1`, "Editar contato"],
		["/contatos/novo", "Novo contato"],
	];
	for (const [caminho, titulo] of paginas) {
		await page.goto(caminho);
		await expect(page.getByRole("heading", { name: titulo }).first()).toBeVisible();
		await expectAccessible(page);
	}

	// Lista com a ficha aberta ao lado e o enquadramento da foto de um contato novo.
	await page.goto(`/contatos?busca=${encodeURIComponent(contato.nome)}`);
	await page.getByRole("button", { name: contato.nome, exact: true }).click();
	await expect(
		page.getByRole("region", { name: "Detalhes do contato" }).getByRole("heading", { level: 1 }),
	).toBeVisible();
	await expectAccessible(page);
	await page.goto("/contatos/novo");
	await page.getByLabel("Foto do contato").setInputFiles({
		name: "rosto.png",
		mimeType: "image/png",
		buffer: Buffer.from(png({ width: 300, height: 400 })),
	});
	await expect(page.getByRole("dialog", { name: "Centralizar foto" })).toBeVisible();
	await expectAccessible(page);
});

// Separado da listagem e dos contatos para caber no tempo de um teste.
test("painel do gerente: contratos", async ({ page }) => {
	await entrar(page, "gerente");
	const paginas: [string, string][] = [
		["/contratos", "Contratos"],
		["/administracao/imoveis-proprios", "Imóveis próprios"],
		["/contratos?modalidade=venda", "Contratos · Venda"],
		["/contratos/configuracao", "Configuração padrão"],
		["/contratos/novo?modalidade=venda", "Adicionar contrato de compra e venda · Venda"],
		["/contratos/novo?modalidade=temporada&externo=1", "Adicionar contrato externo · Temporada"],
	];
	for (const [caminho, titulo] of paginas) {
		await page.goto(caminho);
		await expect(page.getByRole("heading", { name: titulo }).first()).toBeVisible();
		await expectAccessible(page);
	}
});

test("painel: cadastro (links e envios)", async ({ page }) => {
	await entrar(page, "gerente");
	await page.goto("/cadastro");
	await expect(page.getByRole("heading", { level: 1, name: "Cadastro" })).toBeVisible();
	await expectAccessible(page);
});

test("painel: arquivo, Grupo OLX e solicitações", async ({ page, api }) => {
	const gerente = await api.como("gerente");
	const registro = checked(
		await gerente.post("/api/arquivo", buildArchiveEvent()),
		201,
		archiveWriteResponse,
	).dados;
	await entrar(page, "gerente");
	const paginas: [string, string][] = [
		["/arquivo", "Arquivo"],
		[`/arquivo/${registro.id}`, registro.dados.titulo ?? ""],
		["/integracoes/grupo-olx", "Grupo OLX"],
		["/novidades", "Novidades"],
		["/solicitacoes-edicao", "Solicitações de alteração"],
		["/solicitacoes-exclusao", "Solicitações de exclusão"],
		["/administracao", "Gerente"],
	];
	for (const [caminho, titulo] of paginas) {
		await page.goto(caminho);
		await expect(page.getByRole("heading", { name: titulo }).first()).toBeVisible();
		await expectAccessible(page);
	}
});

test("painel: mapeamento, inserção de dados e ficha da área", async ({ page, api }) => {
	const gerente = await api.como("gerente");
	const area = crypto.randomUUID();
	expect(
		(
			await gerente.post("/api/mapeamento", {
				id: area,
				versao: 0,
				nome: `Área ${faker.string.alpha(8)}`,
				pasta: "",
				cor: "#287244",
				opacidade: 40,
				compartilhada: true,
				pontos: [
					[-35, -7],
					[-34.999, -7],
					[-35, -7.001],
				],
			})
		).status,
	).toBe(200);
	await entrar(page, "gerente");
	await mapaLocal(page);
	const paginas: [string, string][] = [
		["/mapeamento", "Mapeamento"],
		["/mapeamento?config=dados", "Inserção de dados"],
		[`/mapeamento/${area}/editar`, "Editar ficha da área"],
	];
	for (const [caminho, titulo] of paginas) {
		await page.goto(caminho);
		await expect(page.getByRole("heading", { name: titulo }).first()).toBeVisible();
		await expectAccessible(page);
	}
});

test("painel do administrador: usuários", async ({ page, api }) => {
	const usuario = buildUser("corretor");
	const { senha: _senha, ...convidado } = usuario;
	const colega = buildUser("corretor");
	const criado = await api.contaAceita(colega);
	const convite = checked(
		await (await api.como("administrador")).post("/api/usuarios", convidado),
		201,
		createUserResponse,
	).dados;
	await entrar(page, "administrador");
	const paginas: [string, string][] = [
		["/usuarios", "Usuários"],
		["/usuarios/novo", "Novo usuário"],
		[`/usuarios/${criado.id}`, colega.nome],
		[`/usuarios/${convite.id}`, usuario.nome],
	];
	for (const [caminho, titulo] of paginas) {
		await page.goto(caminho);
		await expect(page.getByRole("heading", { level: 1, name: titulo })).toBeVisible();
		await expectAccessible(page);
	}
});

// Roda também no projeto `escuro`, que confere o contraste no tema escuro.
test("painel: menu Aparência aberto", async ({ page }) => {
	await entrar(page, "corretor");
	await page.getByRole("button", { name: "Aparência" }).click();
	await expect(page.getByRole("menu", { name: "Aparência" })).toBeVisible();
	await expectAccessible(page);
});

// Também no projeto `escuro`.
test("painel: filtros avançados abertos", async ({ page }) => {
	await entrar(page, "corretor");
	await page.getByRole("button", { name: "Filtros avançados", exact: true }).click();
	await expect(page.getByRole("dialog", { name: "Filtros avançados" })).toBeVisible();
	await expectAccessible(page);
});

test("listagem com o aviso de falta de permissão", async ({ page }) => {
	await entrar(page, "marketing");
	await page.goto("/solicitacoes-edicao");
	await expect(
		page
			.getByRole("status")
			.filter({ hasText: "Você não tem permissão para acessar aquela página." }),
	).toBeVisible();
	await expectAccessible(page);
});

// Também no projeto `escuro`.
test("painel: menu Compartilhar aberto", async ({ page, api }) => {
	const gerente = await api.como("gerente");
	const { dados } = checked(
		await gerente.post(
			"/api/imoveis",
			buildProperty({ status: "disponivel", publicado_site: true }),
		),
		201,
		propertyCreatedResponse,
	);
	await entrar(page, "gerente");
	await page.goto(`/imovel/${dados.id}`);
	await page.getByRole("button", { name: "Compartilhar" }).first().click();
	await expect(page.getByRole("menu", { name: "Compartilhar" })).toBeVisible();
	await expectAccessible(page);
});
