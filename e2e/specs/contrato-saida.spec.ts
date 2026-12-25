import {
	agreementDetailResponse,
	agreementListResponse,
	agreementWriteResponse,
	contactListResponse,
	contactWriteResponse,
	propertyCreatedResponse,
} from "@crm/shared";
import { buildContact, buildProperty, checked, cpf, faker, presente } from "@crm/testing";

import { entrar, expect, test } from "../fixtures";

import type { Page } from "@playwright/test";

import type { Session } from "@crm/testing";

/** Aviso de quem sai com o formulário alterado. */
const AVISO = /Sair sem salvar\?/;

/** Lista de contratos de locação, para onde salvar leva. */
const LISTA = /\/contratos\?modalidade=locacao/;

const ARQUIVO = {
	name: "assinado.pdf",
	mimeType: "application/pdf",
	buffer: Buffer.from("%PDF-1.4\n%%EOF\n"),
};

/**
 * Imóvel de aluguel sem contrato.
 *
 * @param sessao - Sessão que o cadastra.
 *
 * @returns O imóvel.
 */
async function novoImovel(sessao: Session) {
	return checked(
		await sessao.post(
			"/api/imoveis",
			buildProperty({ tipo_imovel: "casa", finalidade: "aluguel" }),
		),
		201,
		propertyCreatedResponse,
	).dados;
}

/**
 * Contato com um nome que nenhum outro tem.
 *
 * @param sessao - Sessão que o cadastra.
 * @param papel - Começo do nome.
 *
 * @returns O contato.
 */
async function novoContato(sessao: Session, papel: string) {
	return checked(
		await sessao.post(
			"/api/contatos",
			buildContact({ nome: `${papel} ${faker.string.alpha(10)}`, tipo_pessoa: "fisica" }),
		),
		201,
		contactWriteResponse,
	).dados;
}

/**
 * Contrato externo de temporada já gravado, com o imóvel e os contatos dele.
 *
 * @param sessao - Sessão que o cadastra.
 * @param imovelId - Imóvel do contrato; sem ele, um novo.
 *
 * @returns O contrato.
 */
async function contratoGravado(sessao: Session, imovelId?: string) {
	const imovel = imovelId ?? (await novoImovel(sessao)).id;
	const [dono, hospede] = await Promise.all([
		novoContato(sessao, "Dono"),
		novoContato(sessao, "Hóspede"),
	]);
	const parte = (contato: { id: string; nome: string }) => ({
		contato_id: contato.id,
		nome: contato.nome,
		tipo_pessoa: "fisica",
	});
	return checked(
		await sessao.post("/api/contratos", {
			dados: {
				externo: true,
				modalidade: "temporada",
				titulo: `Temporada ${faker.string.alpha(10)}`,
				imovel_id: imovel,
				aluguel: "900.00",
				inicio: "2026-12-20",
				fim: "2027-01-05",
				locadores: [parte(dono)],
				locatarios: [parte(hospede)],
			},
		}),
		201,
		agreementWriteResponse,
	).dados;
}

/**
 * Preenche uma locação externa nova, com o arquivo e duas pessoas cadastradas.
 *
 * @param page - Página da gerente.
 * @param sessao - Sessão que cadastra as pessoas.
 * @param codigo - Código do imóvel.
 */
async function preencherLocacao(page: Page, sessao: Session, codigo: string) {
	const [dona, inquilina] = await Promise.all([
		novoContato(sessao, "Dona"),
		novoContato(sessao, "Inquilina"),
	]);
	await page.goto("/contratos/novo?modalidade=locacao&externo=1");
	await page.getByRole("combobox", { name: /^Garantia/ }).selectOption("seguro");
	await page.getByRole("button", { name: /^Imóvel: / }).click();
	await page.getByRole("combobox", { name: "Pesquisar Imóvel" }).fill(codigo);
	await page.getByRole("option", { name: new RegExp(codigo) }).click();
	await expect(page.getByRole("status").filter({ hasText: "preenchidos" })).toBeVisible();
	for (const [papel, contato] of [
		["Proprietário", dona],
		["Inquilino", inquilina],
	] as const) {
		await page.getByRole("button", { name: `+ Adicionar ${papel.toLowerCase()}` }).click();
		await page.getByRole("button", { name: `Preencher a partir de um contato (${papel})` }).click();
		await page.getByRole("combobox", { name: /Pesquisar/ }).fill(contato.nome);
		await page.getByRole("option", { name: contato.nome, exact: true }).click();
		await expect(page.getByRole("textbox", { name: /^Nome$/ }).last()).toHaveValue(contato.nome);
	}
	await page.getByRole("textbox", { name: /^Início/ }).fill("10/10/2026");
	await page.getByRole("textbox", { name: /^Aluguel mensal/ }).fill("150000");
	await page.getByLabel("Condomínio incluso").check();
	await page.getByLabel("Selecionar contrato (PDF ou Word)").setInputFiles(ARQUIVO);
}

/**
 * Contrato do imóvel, com versões e documentos.
 *
 * @param sessao - Sessão da gestão.
 * @param imovelId - Imóvel.
 *
 * @returns O detalhe.
 */
async function contratoDo(sessao: Session, imovelId: string) {
	const lista = checked(await sessao.get("/api/contratos"), 200, agreementListResponse).dados;
	const linhas = lista.filter((contrato) => contrato.imovel?.id === imovelId);
	expect(linhas).toHaveLength(1);
	return checked(
		await sessao.get(`/api/contratos/${presente(linhas[0]).id}`),
		200,
		agreementDetailResponse,
	).dados;
}

/**
 * Quantos contatos a gestão encontra pelo nome.
 *
 * @param sessao - Sessão da gestão.
 * @param nome - Nome procurado.
 *
 * @returns O total.
 */
async function quantos(sessao: Session, nome: string): Promise<number> {
	const busca = new URLSearchParams({ busca: nome }).toString();
	return checked(await sessao.get(`/api/contatos?${busca}`), 200, contactListResponse).total;
}

/**
 * Responde aos avisos da página e os guarda.
 *
 * @param page - Página da gerente.
 *
 * @returns Os avisos vistos e se a pessoa aceita sair.
 */
function avisosDe(page: Page) {
	const estado = { vistos: new Array<string>(), sair: false };
	page.on("dialog", async (dialogo) => {
		estado.vistos.push(dialogo.message());
		await (estado.sair ? dialogo.accept() : dialogo.dismiss());
	});
	return estado;
}

test.beforeEach(async ({ page }) => {
	await entrar(page, "gerente");
});

test("a conexão cai depois de gravar: tentar de novo abre o contrato salvo, uma vez só", async ({
	page,
	api,
}) => {
	const gerente = await api.como("gerente");
	const imovel = await novoImovel(gerente);
	await preencherLocacao(page, gerente, imovel.codigo_referencia ?? "");
	let caiu = false;
	await page.route("**/api/contratos", async (rota) => {
		if (caiu || rota.request().method() !== "POST") return rota.continue();
		caiu = true;
		await rota.fetch();
		return rota.abort("connectionreset");
	});
	const salvar = page.getByRole("button", { name: "Salvar contrato" });
	await salvar.click();
	await expect(page.getByRole("alert").filter({ hasText: "Não foi possível" })).toBeVisible();
	await salvar.click();
	await expect(page).toHaveURL(LISTA);
	const contrato = await contratoDo(gerente, imovel.id);
	expect(contrato.versoes).toHaveLength(1);
	expect(contrato.documentos).toHaveLength(1);
});

test("arquivo que não vai: o contrato fica, o formulário avisa e a nova tentativa manda só o arquivo", async ({
	page,
	api,
}) => {
	const gerente = await api.como("gerente");
	const imovel = await novoImovel(gerente);
	await preencherLocacao(page, gerente, imovel.codigo_referencia ?? "");
	let recusas = 2;
	await page.route("**/api/contratos/*/documentos", async (rota) => {
		if (recusas === 0) return rota.continue();
		recusas -= 1;
		return rota.abort("connectionreset");
	});
	const salvar = page.getByRole("button", { name: "Salvar contrato" });
	await salvar.click();
	const aviso = page.getByRole("alert").filter({ hasText: "Contrato salvo" });
	await expect(aviso).toContainText("Contrato salvo, mas o arquivo não foi enviado.");
	await expect(page.getByText("assinado.pdf")).toBeVisible();

	const gravacoes: string[] = [];
	page.on("request", (pedido) => {
		if (["POST", "PUT"].includes(pedido.method())) gravacoes.push(new URL(pedido.url()).pathname);
	});
	// Sair agora perderia o arquivo.
	const avisos = avisosDe(page);
	await page.getByRole("link", { name: "Voltar aos contratos" }).click();
	await expect.poll(() => avisos.vistos.length).toBe(1);
	expect(avisos.vistos[0]).toMatch(AVISO);

	await expect(salvar).toBeEnabled();
	await salvar.click();
	await expect.poll(() => gravacoes.length).toBe(1);
	await expect(salvar).toBeEnabled();
	const contrato = await contratoDo(gerente, imovel.id);
	expect(gravacoes).toEqual([`/api/contratos/${contrato.id}/documentos`]);

	// Um dado corrigido antes da próxima tentativa edita o mesmo contrato.
	await page.getByRole("textbox", { name: /^Aluguel mensal/ }).fill("160000");
	await salvar.click();
	await expect(page).toHaveURL(LISTA);
	const final = await contratoDo(gerente, imovel.id);
	expect(final.versoes).toHaveLength(2);
	expect(final.dados.aluguel).toBe("1600.00");
	expect(final.documentos).toHaveLength(1);
	expect(avisos.vistos).toHaveLength(1);
});

test("pessoa nova num contrato cujo arquivo não foi: corrigir o nome não cadastra outra", async ({
	page,
	api,
}) => {
	const gerente = await api.como("gerente");
	const imovel = await novoImovel(gerente);
	const pessoa = (nome: string) => ({
		contato_id: null,
		nome,
		tipo_pessoa: "fisica",
		tratamento: "feminino",
		cpf: cpf(),
		rg: "",
		orgao_expedidor: "",
		cnpj: "",
		representante: "",
		nacionalidade: "Brasileira",
		estado_civil: "solteira",
		profissao: "Professora",
		telefone: "",
		email: "",
		endereco: "Rua Teste, 20",
		conjuge: null,
	});
	const { id } = checked(
		await gerente.post("/api/contratos", {
			dados: {
				modalidade: "locacao",
				imovel_id: imovel.id,
				titulo: "Contrato gerado",
				garantia: "caucao",
				locadores: [pessoa(`Dona ${faker.string.alpha(10)}`)],
				locatarios: [pessoa(`Inquilina ${faker.string.alpha(10)}`)],
				fiadores: [],
				testemunhas: [],
				endereco_imovel: "Rua Exemplo, 100, João Pessoa, PB",
				uso: "Residencial",
				pagamento: "pix",
				indice_reajuste: "IGP-M",
				garantia_valor: "3000.00",
				clausula_garantia: "Caução em dinheiro.",
				cidade_assinatura: "João Pessoa",
				inicio: "2026-10-10",
				fim: "2027-10-10",
				assinatura: "2026-10-10",
				vencimento: "2026-11-10",
				aluguel: "1500.00",
				condominio: "0",
				condominio_incluso: false,
				agua_inclusa: false,
				gas_incluso: false,
				com_administracao: false,
			},
		}),
		201,
		agreementWriteResponse,
	).dados;
	await page.goto(`/contratos/${id}`);
	await page.getByRole("button", { name: "+ Adicionar inquilino" }).click();
	const nome = `Nova ${faker.string.alpha(12)}`;
	const campoNome = page.getByRole("textbox", { name: /^Nome$/ }).last();
	await campoNome.fill(nome);
	await page.getByRole("combobox", { name: "Tratamento" }).last().selectOption("feminino");
	await page.getByRole("textbox", { name: "CPF", exact: true }).last().fill(cpf());
	await page.getByRole("combobox", { name: "Estado civil" }).last().selectOption("solteiro");
	await page.getByRole("textbox", { name: "Profissão" }).last().fill("Médica");
	await page.getByLabel("Selecionar arquivo").setInputFiles(ARQUIVO);
	let caiu = false;
	await page.route("**/api/contratos/*/documentos", async (rota) => {
		if (caiu) return rota.continue();
		caiu = true;
		return rota.abort("connectionreset");
	});
	const salvar = page.getByRole("button", { name: "Salvar contrato" });
	await salvar.click();
	await expect(page.getByRole("alert").filter({ hasText: "Contrato salvo" })).toBeVisible();
	await campoNome.fill(`${nome} Souza`);
	await salvar.click();
	await expect(page).toHaveURL(LISTA);
	const contrato = await contratoDo(gerente, imovel.id);
	expect(contrato.dados.locatarios[1]?.nome).toBe(`${nome} Souza`);
	expect(contrato.documentos).toHaveLength(1);
	expect(await quantos(gerente, nome)).toBe(1);
});

test("contrato externo de temporada: arquivo que não vai também se envia depois", async ({
	page,
	api,
}) => {
	const gerente = await api.como("gerente");
	const gravado = await contratoGravado(gerente);
	await page.goto(`/contratos/${gravado.id}`);
	await page.getByRole("textbox", { name: "Título" }).fill("Temporada revisada");
	await page.getByLabel("Selecionar contrato (PDF ou Word)").setInputFiles(ARQUIVO);
	let caiu = false;
	await page.route("**/api/contratos/*/documentos", async (rota) => {
		if (caiu) return rota.continue();
		caiu = true;
		return rota.abort("connectionreset");
	});
	const salvar = page.getByRole("button", { name: "Salvar contrato" });
	await salvar.click();
	await expect(
		page.getByRole("alert").filter({ hasText: "Contrato salvo, mas o arquivo não foi enviado." }),
	).toBeVisible();
	await salvar.click();
	await expect(page).toHaveURL(/\/contratos\?modalidade=temporada/);
	await expect(page.getByText("Contrato salvo.", { exact: true })).toBeVisible();
	await expect(page.getByRole("heading", { name: "Temporada revisada" })).toBeVisible();
	const contrato = await contratoDo(gerente, gravado.imovel_id);
	expect(contrato.titulo).toBe("Temporada revisada");
	expect(contrato.versoes).toHaveLength(2);
	expect(contrato.documentos).toHaveLength(1);
});

test("um segundo toque em salvar não grava o contrato em dobro", async ({ page, api }) => {
	const gerente = await api.como("gerente");
	const gravado = await contratoGravado(gerente);
	await page.goto(`/contratos/${gravado.id}`);
	await page.getByRole("textbox", { name: "Título" }).fill("Temporada em dobro");
	const lista = Promise.withResolvers<undefined>();
	const daLista = "/contratos?modalidade=temporada";
	const pedida = page.waitForRequest((pedido) => pedido.url().includes(daLista));
	await page.route(
		(url) => url.href.includes(daLista),
		async (rota) => {
			await lista.promise;
			await rota.continue();
		},
	);
	await page.getByRole("button", { name: "Salvar contrato" }).click();
	await pedida;
	await expect(page.getByRole("button", { name: "Salvando…" })).toBeDisabled();
	lista.resolve(undefined);
	await expect(page).toHaveURL(/modalidade=temporada/);
	expect((await contratoDo(gerente, gravado.imovel_id)).versoes).toHaveLength(2);
});

test("sair de contrato novo ou editado pergunta antes: link e voltar do navegador", async ({
	page,
	api,
}) => {
	const gerente = await api.como("gerente");
	const gravado = await contratoGravado(gerente);
	const avisos = avisosDe(page);
	for (const [caminho, campo] of [
		["/contratos/novo?modalidade=locacao", "Nome do contrato"],
		["/contratos/novo?modalidade=venda", "Título"],
		[`/contratos/${gravado.id}`, "Título"],
	] as const) {
		avisos.vistos.length = 0;
		avisos.sair = false;
		await page.goto("/contratos");
		await page.goto(caminho);
		const voltar = page.getByRole("link", { name: "Voltar aos contratos" });
		await page.getByRole("textbox", { name: campo }).fill("Alterado");
		await voltar.click();
		await expect.poll(() => avisos.vistos.length, caminho).toBe(1);
		await page.evaluate(() => {
			history.back();
		});
		await expect.poll(() => avisos.vistos.length, caminho).toBeGreaterThan(1);
		for (const aviso of avisos.vistos.slice(0, 1)) expect(aviso).toMatch(AVISO);
		await expect(page.getByRole("textbox", { name: campo })).toHaveValue("Alterado");
		avisos.sair = true;
		await voltar.click();
		await expect(page).toHaveURL(/\/contratos\?modalidade=/);
	}
	// Sem nada alterado, ninguém pergunta.
	avisos.vistos.length = 0;
	await page.goto(`/contratos/${gravado.id}`);
	await page.getByRole("link", { name: "Voltar aos contratos" }).click();
	await expect(page).toHaveURL(/\/contratos\?modalidade=temporada/);
	expect(avisos.vistos).toEqual([]);
});

test("sair da configuração alterada pergunta antes, e salvar não pergunta", async ({ page }) => {
	const avisos = avisosDe(page);
	await page.goto("/contratos/configuracao?modalidade=locacao");
	const prazo = page.getByRole("spinbutton", { name: "Prazo em meses" });
	const antes = await prazo.inputValue();
	await prazo.fill("18");
	await page.getByRole("link", { name: "Voltar aos contratos" }).click();
	await expect.poll(() => avisos.vistos.length).toBe(1);
	expect(avisos.vistos[0]).toMatch(AVISO);
	await expect(prazo).toHaveValue("18");
	await prazo.fill(antes);
	await page.getByRole("button", { name: "Salvar configuração" }).click();
	await expect(page).toHaveURL(LISTA);
	expect(avisos.vistos).toHaveLength(1);
});

test("imóvel que ganhou contrato enquanto o formulário estava aberto: o aviso abre o contrato em outra aba", async ({
	page,
	api,
}) => {
	const gerente = await api.como("gerente");
	const imovel = await novoImovel(gerente);
	await preencherLocacao(page, gerente, imovel.codigo_referencia ?? "");
	const existente = await contratoGravado(gerente, imovel.id);
	await page.getByRole("button", { name: "Salvar contrato" }).click();
	const aviso = page.getByRole("alert").filter({ hasText: "já possui um contrato" });
	await expect(aviso).toContainText(`Este imóvel já possui um contrato: ${existente.titulo}.`);
	const aba = page.waitForEvent("popup");
	await aviso.getByRole("link", { name: "Abrir contrato em nova aba" }).click();
	const outra = await aba;
	await expect(outra).toHaveURL(new RegExp(`/contratos/${existente.id}$`));
	await expect(outra.getByRole("textbox", { name: "Título" })).toHaveValue(existente.titulo);
	await expect(page.getByRole("textbox", { name: /^Aluguel mensal/ })).toHaveValue("R$ 1.500,00");
});
