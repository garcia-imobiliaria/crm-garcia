import { readFileSync } from "node:fs";
import path from "node:path";

import AxeBuilder from "@axe-core/playwright";
import { test as base, expect } from "@playwright/test";

import {
	contaAceita,
	emailTeste,
	NOME_COOKIE,
	portaDoWorker,
	presente,
	reseedFor,
	SENHA_TESTE,
	StackClient,
	subirServidorDeTeste,
} from "@crm/testing";

import type { Browser, BrowserContext, Page } from "@playwright/test";

import type { Perfil } from "@crm/shared";
import type { ServidorDeTeste, Session, TestUser } from "@crm/testing";

// Um worker novo (após uma falha) não pode repetir e-mails e títulos já criados na mesma execução.
reseedFor(`${String(process.pid)}-${String(Date.now())}`);

/** Versão do painel em teste (a do `package.json` da raiz), a que o aviso de novidades anuncia. */
const VERSAO_ATUAL = (
	JSON.parse(readFileSync(path.resolve(import.meta.dirname, "../package.json"), "utf8")) as {
		version: string;
	}
).version;

/** Onde o painel guarda a última versão cujo aviso o navegador já viu. */
const CHAVE_NOVIDADES_VISTAS = "crm:novidades-vistas";

/** Hosts servidos pelo ambiente de teste; o resto da rede é bloqueado. */
const HOSTS_LOCAIS = new Set(["localhost", "127.0.0.1"]);

/** Acesso à API do painel para preparar e conferir dados. */
export interface Api {
	/**
	 * Sessão autenticada da conta de teste de um perfil.
	 *
	 * @param perfil - Perfil da conta semeada.
	 *
	 * @returns A sessão, reaproveitada entre os testes do worker.
	 */
	como: (perfil: Perfil) => Promise<Session>;

	/**
	 * Conta nova que já aceitou o convite e entra com a senha do usuário.
	 *
	 * @param usuario - Pessoa convidada (`buildUser`).
	 *
	 * @returns A conta criada.
	 */
	contaAceita: (usuario: TestUser) => ReturnType<typeof contaAceita>;
}

/** Um caminho da API que o teste mantém sem resposta. */
export interface ApiSegurada {
	/** Espera o primeiro pedido chegar à API e parar. */
	chegou: () => Promise<void>;

	/**
	 * Deixa os pedidos seguirem; os próximos já não param.
	 *
	 * @param status - Quando informado, os pedidos parados recebem essa falha.
	 *
	 * @returns Quantos pedidos estavam parados.
	 */
	liberar: (status?: number) => Promise<number>;
}

// Uma sessão por perfil e por worker. O limitador de login da API é por IP (20 por 15 minutos) e
// por servidor, então os testes entram pela API e só os testes de login usam o formulário.
const sessoes = new Map<Perfil, Session>();

/** URL do painel do servidor deste worker, definida pela fixture `servidor`. */
let baseDoWorker: string | undefined;

/**
 * Sessão da API da conta de teste de um perfil, criada uma vez por worker.
 *
 * @param perfil - Perfil da conta semeada.
 *
 * @returns A sessão autenticada.
 */
async function sessaoDe(perfil: Perfil): Promise<Session> {
	const existente = sessoes.get(perfil);
	if (existente) return existente;
	const cliente = new StackClient(presente(baseDoWorker, "servidor do worker"));
	const nova = await cliente.login(emailTeste(perfil), SENHA_TESTE);
	sessoes.set(perfil, nova);
	return nova;
}

/**
 * Bloqueia tudo que não é local, para o resultado não depender da internet.
 *
 * @param contexto - Contexto do navegador; vale para todas as páginas dele.
 */
async function bloquearRedeExterna(contexto: BrowserContext): Promise<void> {
	await contexto.route("**/*", (rota) =>
		HOSTS_LOCAIS.has(new URL(rota.request().url()).hostname) ? rota.continue() : rota.abort(),
	);
}

/**
 * Abre um navegador separado, sem sessão, como o de um cliente que recebeu um link.
 *
 * @param browser - Navegador do teste.
 *
 * @returns O contexto, com a rede externa bloqueada; feche-o no fim do teste.
 */
export async function navegadorDoCliente(browser: Browser): Promise<BrowserContext> {
	const contexto = await browser.newContext();
	await bloquearRedeExterna(contexto);
	return contexto;
}

/**
 * `test` do Playwright com a rede externa bloqueada em todas as páginas: mapas, CEP e
 * fontes de terceiros não podem tornar o resultado dependente da internet.
 */
export const test = base.extend<
	{
		redeLocal: undefined;
		politicaRespeitada: undefined;
		novidadesVistas: boolean;
		marcarNovidadesVistas: undefined;
		segurarNaApi: (caminho: string) => Promise<ApiSegurada>;
	},
	{ api: Api; servidor: ServidorDeTeste }
>({
	// Cada worker tem o próprio ambiente de teste (painel compilado + API + banco descartável com
	// os dados de exemplo), então os workers não disputam dados, contagens nem o limitador de login.
	servidor: [
		// O Playwright exige desestruturar o primeiro argumento; `browserName` só cumpre essa exigência.
		async ({ browserName: _navegador }, use, info) => {
			const servidor = await subirServidorDeTeste({
				comando: ["bun", "test/support/servidor-e2e.ts"],
				cwd: path.resolve(import.meta.dirname, "../apps/api"),
				env: { E2E_PORTA: String(portaDoWorker(info.workerIndex)), E2E_SEED: "1" },
				prazoMs: 180_000,
				prefixo: `[servidor ${String(info.workerIndex)}]`,
			});
			baseDoWorker = servidor.base;
			sessoes.clear();
			await use(servidor);
			baseDoWorker = undefined;
			await servidor.encerrar();
		},
		{ scope: "worker", timeout: 240_000 },
	],
	baseURL: async ({ servidor }, use) => {
		await use(servidor.base);
	},
	api: [
		async ({ servidor: _servidor }, use) => {
			await use({
				como: sessaoDe,
				contaAceita: async (usuario) =>
					contaAceita(
						new StackClient(presente(baseDoWorker, "servidor do worker")),
						await sessaoDe("administrador"),
						usuario,
					),
			});
		},
		{ scope: "worker" },
	],
	// Páginas do Next chegam como HTML antes de o React assumir. Preencher ou clicar nesse
	// intervalo perde o valor (o React reinicia o campo) ou o clique (ainda sem manipulador).
	// Por isso `goto` só devolve a página depois que a rede acalma, ou seja, já hidratada.
	page: async ({ page }, use) => {
		const irPara = page.goto.bind(page);
		page.goto = async (url, opcoes) => {
			const resposta = await irPara(url, opcoes);
			await page.waitForLoadState("networkidle");
			return resposta;
		};
		await use(page);
	},
	// `page.route` só vê os pedidos do navegador. O que o painel busca no servidor (as listas) para
	// aqui, num portão do servidor de teste (`apps/api/test/support/portao.ts`), por caminho exato,
	// como `/api/contatos`. O que o teste não liberar é liberado no fim.
	segurarNaApi: async ({ servidor }, use) => {
		const abertos = new Set<string>();
		const controlar = async (metodo: string, caminho: string, status?: number) => {
			const url = new URL("/__portao", presente(servidor.api, "URL da API de teste"));
			url.searchParams.set("caminho", caminho);
			if (status !== undefined) url.searchParams.set("status", String(status));
			const resposta = await fetch(url, { method: metodo });
			if (!resposta.ok) throw new Error(`O portão respondeu ${String(resposta.status)}.`);
			return resposta.text();
		};
		const liberar = async (caminho: string, status?: number) => {
			if (!abertos.delete(caminho)) return 0;
			return Number(await controlar("DELETE", caminho, status));
		};
		await use(async (caminho) => {
			await controlar("POST", caminho);
			abertos.add(caminho);
			return {
				chegou: async () => {
					await controlar("GET", caminho);
				},
				liberar: (status) => liberar(caminho, status),
			};
		});
		for (const caminho of abertos) await liberar(caminho);
	},
	// O aviso de atualização flutua sobre o painel na primeira visita; para não cobrir os outros
	// testes, o navegador já começa tendo visto a versão. Só o teste do aviso desliga isto.
	novidadesVistas: [true, { option: true }],
	marcarNovidadesVistas: [
		async ({ context, novidadesVistas }, use) => {
			if (novidadesVistas)
				await context.addInitScript(
					({ chave, versao }) => {
						try {
							localStorage.setItem(chave, versao);
						} catch {
							// Página sem armazenamento (about:blank): nada a marcar.
						}
					},
					{ chave: CHAVE_NOVIDADES_VISTAS, versao: VERSAO_ATUAL },
				);
			await use(undefined);
		},
		{ auto: true },
	],
	// A política de conteúdo completa ainda só observa (`cabecalhosDeSeguranca`): um recurso fora
	// dela aparece no console e reprova o teste, antes de ela passar a bloquear.
	politicaRespeitada: [
		async ({ context }, use) => {
			const violacoes: string[] = [];
			context.on("console", (mensagem) => {
				if (
					/violates the following.*report.only|report.only.*violates the following/is.test(
						mensagem.text(),
					)
				)
					violacoes.push(mensagem.text());
			});
			await use(undefined);
			expect(violacoes).toEqual([]);
		},
		{ auto: true },
	],
	redeLocal: [
		async ({ page }, use) => {
			await bloquearRedeExterna(page.context());
			await use(undefined);
		},
		{ auto: true },
	],
});

export { expect };

/**
 * Entra no painel sem passar pelo formulário: usa a sessão da API da conta de teste do perfil
 * e a entrega ao navegador no cookie, como o login faria. Espera a listagem de imóveis.
 *
 * @param page - Página do teste.
 * @param perfil - Perfil da conta semeada, como `corretor`.
 */
export async function entrar(page: Page, perfil: Perfil): Promise<void> {
	const sessao = await sessaoDe(perfil);
	await page.context().addCookies([
		{
			name: NOME_COOKIE,
			value: presente(sessao.cookie),
			url: sessao.baseUrl,
			httpOnly: true,
			sameSite: "Strict",
		},
	]);
	await page.goto("/");
	await expect(page.getByRole("heading", { level: 1, name: "Imóveis" })).toBeVisible();
}

/**
 * Sai do painel e espera a tela de login, para que a resposta do logout (que apaga o cookie)
 * não chegue depois de uma nova sessão ser entregue ao navegador.
 *
 * @param page - Página do teste.
 */
export async function sair(page: Page): Promise<void> {
	await abrirMenuNoCelular(page);
	await page.getByRole("button", { name: "Sair" }).click();
	await expect(page).toHaveURL(/\/login$/);
}

/**
 * No celular o menu lateral fica numa gaveta: abre-a antes de usar um item ou o Sair. No
 * computador não faz nada.
 *
 * @param page - Página do teste.
 */
export async function abrirMenuNoCelular(page: Page): Promise<void> {
	const abrir = page.getByRole("button", { name: "Abrir menu" });
	if (await abrir.isVisible()) {
		await abrir.click();
		await expect(page.getByRole("dialog", { name: "Menu" })).toBeVisible();
	}
}

/**
 * Entra pelo formulário de login, para os testes que cobrem o próprio login.
 *
 * @param page - Página do teste.
 * @param perfil - Perfil da conta semeada, como `corretor`.
 */
export async function entrarPelaInterface(page: Page, perfil: Perfil): Promise<void> {
	await page.goto("/login");
	await page.getByPlaceholder("E-mail").fill(emailTeste(perfil));
	await page.getByLabel("Senha", { exact: true }).fill(SENHA_TESTE);
	await page.getByRole("button", { name: "ENTRAR" }).click();
	await expect(page.getByRole("heading", { level: 1, name: "Imóveis" })).toBeVisible();
}

/**
 * Falha se a página tiver violações de acessibilidade graves ou críticas (axe, WCAG A e AA).
 *
 * @param page - Página já carregada e estável.
 */
export async function expectAccessible(page: Page): Promise<void> {
	// Depois de uma navegação no cliente, o Next atualiza o <title> logo após o conteúdo; o axe
	// rodando antes disso acusava "document-title" de forma intermitente.
	await expect(page).toHaveTitle(/\S/);
	const resultado = await new AxeBuilder({ page })
		.withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
		.analyze();
	const graves = resultado.violations.filter(
		(violacao) => violacao.impact === "serious" || violacao.impact === "critical",
	);
	// `soft`: uma execução lista as violações de todas as páginas, não só a primeira.
	expect
		.soft(
			graves.map(
				(violacao) =>
					`${violacao.id} (${String(violacao.nodes.length)}): ${violacao.help}\n${violacao.nodes
						.slice(0, 5)
						.map(
							(alvo) =>
								`    ${alvo.target.join(" ")} — ${alvo.failureSummary?.split("\n")[1] ?? ""}`,
						)
						.join("\n")}`,
			),
			`Violações em ${page.url()}`,
		)
		.toEqual([]);
}
