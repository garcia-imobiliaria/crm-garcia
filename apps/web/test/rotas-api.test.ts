import { expect, test } from "vitest";
import { arquivoBinario, ROTAS_API } from "../lib/rotas-api";

const id = "7d0f3f5e-8c1a-4c2b-9a39-3f4f6f1d2b10";
const doc = "0b7c1e2a-5d6f-4a8b-9c0d-1e2f3a4b5c6d";

test("fotos e documentos de contatos são arquivos; a ficha e a lista continuam JSON", () => {
	expect(arquivoBinario(`contatos/${id}/foto`)).toBe(true);
	expect(arquivoBinario(`contatos/${id}/documentos/${doc}`)).toBe(true);
	expect(arquivoBinario(`documentos/${doc}`)).toBe(true);
	expect(arquivoBinario(`arquivos/${doc}.jpg`)).toBe(true);
	expect(arquivoBinario(`contatos/${id}`)).toBe(false);
	expect(arquivoBinario(`contatos/${id}/documentos`)).toBe(false);
	expect(arquivoBinario(`contatos/${id}/foto/extra`)).toBe(false);
});

test("o painel encaminha as rotas de documentos, foto, vínculos pessoais e sugestões", () => {
	const aceita = (metodo: string, caminho: string) =>
		ROTAS_API.some(([m, r]) => m === metodo && r.test(caminho));
	for (const [metodo, caminho] of [
		["GET", `contatos/${id}/documentos`],
		["POST", `contatos/${id}/documentos`],
		["GET", `contatos/${id}/documentos/${doc}`],
		["DELETE", `contatos/${id}/documentos/${doc}`],
		["GET", `contatos/${id}/foto`],
		["PUT", `contatos/${id}/foto`],
		["DELETE", `contatos/${id}/foto`],
		["POST", `contatos/${id}/relacoes`],
		["GET", "contatos-acessos"],
		["POST", "enderecos/sugestoes"],
	])
		expect(aceita(metodo, caminho), `${metodo} ${caminho}`).toBe(true);
	expect(aceita("PUT", `contatos/${id}/documentos/${doc}`)).toBe(false);
	expect(aceita("POST", `contatos/${id}/foto`)).toBe(false);
});
