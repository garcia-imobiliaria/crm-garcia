import { readdirSync } from "node:fs";
import path from "node:path";

import {
	agreementWriteResponse,
	archiveWriteResponse,
	contactWriteResponse,
	propertyCreatedResponse,
	userListResponse,
} from "@crm/shared";
import {
	buildArchiveEvent,
	buildContact,
	buildProperty,
	checked,
	faker,
	png,
	presente,
} from "@crm/testing";

import { abrirMenuNoCelular, entrar, expect, test } from "../fixtures";
import { gravadorVisual } from "../support/gravador-visual";
import { mapaLocal } from "../support/mapa-local";
import { AREA_DO_MAPA, SECOES_DO_MENU, vigiarPaginas } from "../support/vigia-visual";

import type { Api } from "../fixtures";

/** The broker's own requests: every other role is sent back to the list. */
const SO_DO_CORRETOR = "/solicitacoes";

/**
 * Creates one record of each kind, for the pages that show one.
 *
 * @param api - API sessions of the test accounts.
 *
 * @returns The path that fills each route with an id.
 */
async function registros(api: Api): Promise<Record<string, string>> {
	const gerente = await api.como("gerente");
	const imovel = checked(
		await gerente.post(
			"/api/imoveis",
			buildProperty({ tipo_imovel: "casa", finalidade: "aluguel" }),
		),
		201,
		propertyCreatedResponse,
	).dados;
	await gerente.upload(`/api/imoveis/${imovel.id}/fotos`, png(), "image/png");
	const criarContato = async () =>
		checked(
			await gerente.post("/api/contatos", buildContact({ tipo_pessoa: "fisica" })),
			201,
			contactWriteResponse,
		).dados;
	const contato = await criarContato();
	const inquilino = await criarContato();
	const evento = checked(
		await gerente.post("/api/arquivo", buildArchiveEvent()),
		201,
		archiveWriteResponse,
	).dados;
	const contrato = checked(
		await gerente.post("/api/contratos", {
			dados: {
				externo: true,
				modalidade: "locacao",
				titulo: "Contrato para o carregamento",
				imovel_id: imovel.id,
				aluguel: "1500",
				inicio: "2026-01-01",
				fim: "2030-01-01",
				locadores: [{ contato_id: contato.id, nome: contato.nome, tipo_pessoa: "fisica" }],
				locatarios: [{ contato_id: inquilino.id, nome: inquilino.nome, tipo_pessoa: "fisica" }],
			},
		}),
		201,
		agreementWriteResponse,
	).dados;
	const area = crypto.randomUUID();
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
	});
	const administrador = await api.como("administrador");
	const [usuario] = checked(await administrador.get("/api/usuarios"), 200, userListResponse).dados;
	return {
		"/imovel/[id]": `/imovel/${imovel.id}`,
		"/imovel/[id]/editar": `/imovel/${imovel.id}/editar`,
		"/imovel/[id]/midia": `/imovel/${imovel.id}/midia`,
		"/contatos/[id]": `/contatos/${contato.id}`,
		"/arquivo/[id]": `/arquivo/${evento.id}`,
		"/contratos/[id]": `/contratos/${contrato.id}`,
		"/mapeamento/[id]/editar": `/mapeamento/${area}/editar`,
		"/usuarios/[id]": `/usuarios/${presente(usuario).id}`,
		"/site/imovel/[id]": `/site/imovel/${imovel.id}`,
		"/site/[...resto]": "/site/pagina-que-nao-existe",
	};
}

/**
 * Routes of the pages under a folder of `app/`, read from disk so a new page is checked too.
 *
 * @param pasta - Folder inside `apps/web/app`.
 *
 * @returns The routes, without route groups, with ids as `[id]`.
 */
function rotas(pasta: string): string[] {
	const raiz = path.resolve(import.meta.dirname, "../../apps/web/app");
	return readdirSync(path.join(raiz, pasta), { recursive: true, encoding: "utf8" })
		.filter((arquivo) => path.basename(arquivo) === "page.tsx")
		.map((arquivo) => path.dirname(path.join(pasta, arquivo)).split(path.sep))
		.map((partes) => `/${partes.filter((parte) => !/^(\(.*\)|\.)$/.test(parte)).join("/")}`)
		.toSorted();
}

test("as seções do menu carregam sem defeito", async ({ page, colorScheme }) => {
	await mapaLocal(page, { limites: AREA_DO_MAPA });
	await entrar(page, "gerente");
	const gravador = await gravadorVisual(page);
	await page.reload();
	await vigiarPaginas(
		page,
		gravador,
		SECOES_DO_MENU.map(([rotulo, caminho]) => ({
			nome: `menu ${caminho}`,
			caminho,
			abrir: async () => {
				await abrirMenuNoCelular(page);
				await page
					.getByRole("navigation", { name: "Navegação principal" })
					.getByRole("link", { name: rotulo })
					.click();
			},
		})),
		colorScheme === "dark" ? "escuro" : "claro",
	);
});

test("todas as páginas do painel abrem sem defeito", async ({ page, api, colorScheme }) => {
	const caminhos = await registros(api);
	await mapaLocal(page, { limites: AREA_DO_MAPA });
	await entrar(page, "administrador");
	const gravador = await gravadorVisual(page);
	await vigiarPaginas(
		page,
		gravador,
		rotas("(painel)")
			.filter((rota) => rota !== SO_DO_CORRETOR)
			.map((rota) => {
				const caminho = caminhos[rota] ?? rota;
				expect(caminho, `falta criar um registro para ${rota}`).not.toContain("[");
				return { nome: rota, caminho, abrir: () => page.goto(caminho) };
			}),
		colorScheme === "dark" ? "escuro" : "claro",
	);
});

test("a página que só o corretor abre carrega sem defeito", async ({ page, colorScheme }) => {
	await entrar(page, "corretor");
	const gravador = await gravadorVisual(page);
	await vigiarPaginas(
		page,
		gravador,
		[{ nome: SO_DO_CORRETOR, caminho: SO_DO_CORRETOR, abrir: () => page.goto(SO_DO_CORRETOR) }],
		colorScheme === "dark" ? "escuro" : "claro",
	);
});

test("todas as páginas do site abrem sem defeito", async ({ page, api, colorScheme }) => {
	test.skip(colorScheme === "dark", "O site só tem o tema claro.");
	const caminhos = await registros(api);
	await mapaLocal(page);
	const gravador = await gravadorVisual(page);
	await vigiarPaginas(
		page,
		gravador,
		rotas("site").map((rota) => {
			const caminho = caminhos[rota] ?? rota;
			return { nome: rota, caminho, abrir: () => page.goto(caminho) };
		}),
		"claro",
	);
});
