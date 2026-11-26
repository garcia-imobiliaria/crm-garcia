import { expect, test } from "vitest";

import { arquivoBinario, pdfDeContrato, ROTAS_API } from "../lib/rotas-api";

const id = "7d0f3f5e-8c1a-4c2b-9a39-3f4f6f1d2b10";
const documento = "0b7c1e2a-5d6f-4a8b-9c0d-1e2f3a4b5c6d";

test("fotos e documentos de contatos são arquivos; a ficha e a lista continuam JSON", () => {
	expect(arquivoBinario(`contatos/${id}/foto`)).toBe(true);
	expect(arquivoBinario(`contatos/${id}/documentos/${documento}`)).toBe(true);
	expect(arquivoBinario(`documentos/${documento}`)).toBe(true);
	expect(arquivoBinario(`fotos/${documento}`)).toBe(true);
	expect(arquivoBinario(`fotos/${documento}/extra`)).toBe(false);
	expect(arquivoBinario(`arquivos/${documento}.jpg`)).toBe(false);
	expect(arquivoBinario(`contatos/${id}`)).toBe(false);
	expect(arquivoBinario(`contatos/${id}/documentos`)).toBe(false);
	expect(arquivoBinario(`contatos/${id}/foto/extra`)).toBe(false);
});

test("o painel encaminha as rotas de documentos, foto, vínculos pessoais e sugestões", () => {
	const aceita = (metodo: string, caminho: string) =>
		ROTAS_API.some(([metodoRota, padrao]) => metodoRota === metodo && padrao.test(caminho));
	for (const [metodo, caminho] of [
		["GET", `contatos/${id}/documentos`],
		["POST", `contatos/${id}/documentos`],
		["GET", `contatos/${id}/documentos/${documento}`],
		["DELETE", `contatos/${id}/documentos/${documento}`],
		["GET", `contatos/${id}/foto`],
		["PUT", `contatos/${id}/foto`],
		["DELETE", `contatos/${id}/foto`],
		["POST", `contatos/${id}/relacoes`],
		["GET", "contatos-acessos"],
		["POST", "enderecos/sugestoes"],
	])
		expect(aceita(metodo, caminho), `${metodo} ${caminho}`).toBe(true);
	expect(aceita("PUT", `contatos/${id}/documentos/${documento}`)).toBe(false);
	expect(aceita("POST", `contatos/${id}/foto`)).toBe(false);
});

test("contratos: rotas encaminhadas, arquivos binários e espera longa só para PDF", () => {
	const aceita = (metodo: string, caminho: string) =>
		ROTAS_API.some(([metodoRota, padrao]) => metodoRota === metodo && padrao.test(caminho));
	for (const [metodo, caminho] of [
		["GET", "contratos"],
		["DELETE", `contratos/${id}/documentos/${documento}`],
		["POST", "contratos"],
		["GET", "contratos/modelo-base"],
		["GET", "contratos/configuracao"],
		["PUT", "contratos/configuracao"],
		["GET", `contratos/${id}`],
		["PUT", `contratos/${id}`],
		["DELETE", `contratos/${id}`],
		["GET", `contratos/${id}/baixar/pdf`],
		["GET", `contratos/${id}/baixar/docx`],
		["POST", `contratos/${id}/documentos`],
		["GET", `contratos/${id}/documentos/${documento}`],
		["GET", `contatos/${id}/conjuges`],
	])
		expect(aceita(metodo, caminho), `${metodo} ${caminho}`).toBe(true);
	expect(aceita("DELETE", "contratos")).toBe(false);
	expect(aceita("GET", `contratos/${id}/baixar/odt`)).toBe(false);
	for (const caminho of [
		"contratos/modelo-base",
		`contratos/${id}/baixar/pdf`,
		`contratos/${id}/documentos/${documento}`,
	])
		expect(arquivoBinario(caminho), caminho).toBe(true);
	expect(arquivoBinario(`contratos/${id}`)).toBe(false);
	expect(arquivoBinario("contratos/configuracao")).toBe(false);
	expect(pdfDeContrato(`contratos/${id}/baixar/pdf`, null)).toBe(true);
	expect(pdfDeContrato(`contratos/${id}/documentos/${documento}`, "pdf")).toBe(true);
	expect(pdfDeContrato(`contratos/${id}/documentos/${documento}`, null)).toBe(false);
	expect(pdfDeContrato(`contratos/${id}/baixar/docx`, null)).toBe(false);
});

test("vistorias passam como Excel/PDF binário e só PDF recebe prazo de conversão", () => {
	for (const formato of ["xlsx", "pdf"]) {
		const caminho = `contratos/${id}/vistoria/${formato}`;
		expect(ROTAS_API.some(([metodo, padrao]) => metodo === "GET" && padrao.test(caminho))).toBe(
			true,
		);
		expect(arquivoBinario(caminho)).toBe(true);
		expect(pdfDeContrato(caminho, null)).toBe(formato === "pdf");
	}
	expect(arquivoBinario(`contratos/${id}/vistoria/txt`)).toBe(false);
});
