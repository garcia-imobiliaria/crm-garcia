import { expect, test } from "vitest";

import { componentesEndereco, consultarSugestoes } from "../../src/enderecos/sugestoesEndereco";
import { usuarioCom } from "../apoio/permissoes";

import type { RespostaGoogle } from "../../src/enderecos/sugestoesEndereco";

const sessao = "sessao-teste-123";
const corretor = usuarioCom("corretor");
const detalhes = {
	addressComponents: [
		{ types: ["route"], longText: "Rua Teste" },
		{ types: ["street_number"], longText: "130" },
		{ types: ["sublocality_level_1", "sublocality"], longText: "Tambaú" },
		{ types: ["administrative_area_level_2"], longText: "João Pessoa" },
		{ types: ["administrative_area_level_1"], longText: "Paraíba", shortText: "PB" },
		{ types: ["postal_code"], longText: "58039-000" },
	],
};

/**
 * Fake Google endpoint that records the calls and answers with a fixed status.
 *
 * @param status - HTTP status to answer with.
 *
 * @returns The fake and the recorded calls.
 */
function google(status = 200) {
	const chamadas: { url: string; init: RequestInit }[] = [];
	const buscar = (url: string, init: RequestInit): Promise<RespostaGoogle> => {
		chamadas.push({ url, init });
		const corpo =
			url.includes(":autocomplete") ?
				{
					suggestions: [
						{ placePrediction: { placeId: "abc123", text: { text: "Rua Teste, João Pessoa" } } },
						{ queryPrediction: { text: { text: "ignorada" } } },
					],
				}
			:	detalhes;
		return Promise.resolve({
			ok: status === 200,
			status,
			json: () => Promise.resolve(corpo),
		});
	};
	return { buscar, chamadas };
}

test("componentes do endereço vêm do Google, com UF curta e partes ausentes vazias", () => {
	expect(componentesEndereco(detalhes.addressComponents)).toEqual({
		logradouro: "Rua Teste",
		numero: "130",
		bairro: "Tambaú",
		cidade: "João Pessoa",
		estado: "PB",
		cep: "58039-000",
	});
	expect(componentesEndereco(undefined)).toEqual({
		logradouro: "",
		numero: "",
		bairro: "",
		cidade: "",
		estado: "",
		cep: "",
	});
	expect(
		componentesEndereco([{ types: ["locality"], longText: "Cabedelo" }, "lixo", null]).cidade,
	).toBe("Cabedelo");
});

test("sugestões enviam a chave só no cabeçalho e devolvem as previsões de lugar", async () => {
	const { buscar, chamadas } = google();
	const resultado = await consultarSugestoes(
		corretor,
		{ texto: " Rua Teste ", sessao },
		"chave-secreta",
		buscar,
	);
	expect(resultado).toEqual({
		ok: true,
		dados: [{ id: "abc123", texto: "Rua Teste, João Pessoa" }],
	});
	const chamada = chamadas[0];
	expect(chamada?.url).toBe("https://places.googleapis.com/v1/places:autocomplete");
	expect(chamada?.url).not.toContain("chave-secreta");
	expect(new Headers(chamada?.init.headers).get("X-Goog-Api-Key")).toBe("chave-secreta");
	expect(JSON.parse(String(chamada?.init.body))).toMatchObject({
		input: "Rua Teste",
		includedRegionCodes: ["br"],
		sessionToken: sessao,
	});
});

test("detalhes de uma sugestão trazem os componentes do endereço", async () => {
	const { buscar, chamadas } = google();
	const resultado = await consultarSugestoes(
		corretor,
		{ placeId: "abc123", sessao },
		"chave",
		buscar,
	);
	expect(
		resultado.ok && "endereco" in resultado.dados ? resultado.dados.endereco.numero : null,
	).toBe("130");
	expect(chamadas[0]?.url).toBe(
		`https://places.googleapis.com/v1/places/abc123?languageCode=pt-BR&sessionToken=${sessao}`,
	);
	expect(chamadas[0]?.init.method).toBe("GET");
});

test("falhas do Google viram 502 com mensagem para preencher manualmente", async () => {
	const negado = await consultarSugestoes(
		corretor,
		{ texto: "Rua Teste", sessao },
		"chave",
		google(403).buscar,
	);
	expect(negado).toMatchObject({ ok: false, status: 502 });
	expect(!negado.ok && negado.mensagem).toMatch(/Places API/);
	const fora = await consultarSugestoes(
		corretor,
		{ texto: "Rua Teste", sessao },
		"chave",
		google(500).buscar,
	);
	expect(!fora.ok && fora.mensagem).toMatch(/manualmente/);
	const rede = await consultarSugestoes(corretor, { texto: "Rua Teste", sessao }, "chave", () =>
		Promise.reject(new Error("offline")),
	);
	expect(rede).toMatchObject({ ok: false, status: 502 });
});
