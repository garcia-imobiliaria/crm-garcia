import { defeitosDoCarregamento, diferencaDasExcecoes } from "@crm/testing";

import { expect } from "../fixtures";

import { EXCECOES_VISUAIS } from "./excecoes-visuais";

import type { Page } from "@playwright/test";

import type { GravadorVisual } from "./gravador-visual";

/** Sections of the side menu a manager sees; the first one is the page each check starts from. */
export const SECOES_DO_MENU = [
	["Contatos", "/contatos"],
	["Contratos", "/contratos"],
	["Mapeamento", "/mapeamento"],
	["Arquivo", "/arquivo"],
	["Cadastro", "/cadastro"],
	["Gerente", "/administracao"],
	["Grupo OLX", "/integracoes/grupo-olx"],
	["Imóveis", "/"],
] as const;

/** Visible area that holds every seeded property, for the local map to report. */
export const AREA_DO_MAPA = { north: 10, south: -40, east: 0, west: -80 };

/** A page to check and how to open it. */
export interface PaginaVigiada {
	/** Name in the messages and in the list of known defects: the route, without ids. */
	nome: string;

	/** Path the page ends at. */
	caminho: string;
	abrir: () => Promise<unknown>;
}

/**
 * Opens each page on a slowed connection and checks the three rules of `defeitosDoCarregamento`
 * against the known defects. All pages are visited before failing.
 *
 * @param page - Test page, already signed in.
 * @param gravador - Recorder installed in it.
 * @param paginas - Pages to open, in order.
 * @param tema - Theme in use.
 */
export async function vigiarPaginas(
	page: Page,
	gravador: GravadorVisual,
	paginas: PaginaVigiada[],
	tema: "claro" | "escuro",
): Promise<void> {
	const largura = String(page.viewportSize()?.width);
	for (const { nome, caminho, abrir } of paginas) {
		const onde = `${nome} ${largura} ${tema}`;
		const gravacao = await gravador.gravar(caminho, abrir);
		expect
			.soft(
				diferencaDasExcecoes(
					onde,
					defeitosDoCarregamento(gravacao, tema === "escuro"),
					EXCECOES_VISUAIS,
				),
				`carregamento de ${onde}`,
			)
			.toEqual({ novos: [], vencidas: [] });
	}
}
