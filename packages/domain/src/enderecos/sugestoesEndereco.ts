import { addressSuggestionInput } from "@crm/shared";

import { EQUIPE, exigirPerfil } from "../acesso/perfis";

import { limitePorMinuto } from "./limite";

import type { AddressComponents } from "@crm/shared";

import type { Usuario } from "../comum/tipos";

/** Answer of a Google endpoint, as much of `Response` as this module reads. */
export type RespostaGoogle = Pick<Response, "ok" | "status" | "json">;

/** Sends a request to Google; `fetch` in production, a fake in the tests. */
export type BuscarGoogle = (url: string, init: RequestInit) => Promise<RespostaGoogle>;

/** Suggestion request: typed text, or the place chosen among the suggestions. */
export type PedidoSugestao = { sessao: string } & ({ texto: string } | { placeId: string });

/** Suggestions of a typed text, or the parts of the chosen place. */
export type ResultadoSugestao =
	| { ok: true; dados: { id: string; texto: string }[] | { endereco: AddressComponents } }
	| { ok: false; status: number; mensagem: string };

/**
 * Reads the address parts of a Google result (Places API New and Geocoding v4 share the format).
 * A part Google did not return becomes an empty string.
 *
 * @param lista - `addressComponents` of the result.
 *
 * @returns Street, number, neighbourhood, city, state (short code) and CEP.
 */
export function componentesEndereco(lista: unknown): AddressComponents {
	const itens: unknown[] = Array.isArray(lista) ? lista : [];
	const parte = (tipo: string, curto = false): string => {
		for (const componente of itens) {
			if (typeof componente !== "object" || componente === null || !("types" in componente))
				continue;
			const tipos: unknown = componente.types;
			if (!Array.isArray(tipos) || !tipos.includes(tipo)) continue;
			const texto: unknown =
				curto && "shortText" in componente ? componente.shortText
				: "longText" in componente ? componente.longText
				: "";
			return typeof texto === "string" ? texto : "";
		}
		return "";
	};
	return {
		logradouro: parte("route"),
		numero: parte("street_number"),
		bairro: parte("sublocality_level_1") || parte("sublocality"),
		cidade: parte("administrative_area_level_2") || parte("locality"),
		estado: parte("administrative_area_level_1", true),
		cep: parte("postal_code"),
	};
}

/**
 * Place predictions of an autocomplete answer; query predictions are dropped.
 *
 * @param corpo - Parsed body of `places:autocomplete`.
 *
 * @returns Id and text of each suggested place.
 */
function previsoes(corpo: unknown): { id: string; texto: string }[] {
	if (typeof corpo !== "object" || corpo === null || !("suggestions" in corpo)) return [];
	const lista: unknown = corpo.suggestions;
	if (!Array.isArray(lista)) return [];
	const sugestoes: unknown[] = lista;
	const dados: { id: string; texto: string }[] = [];
	for (const sugestao of sugestoes) {
		if (typeof sugestao !== "object" || sugestao === null || !("placePrediction" in sugestao))
			continue;
		const previsao: unknown = sugestao.placePrediction;
		if (
			typeof previsao !== "object" ||
			previsao === null ||
			!("placeId" in previsao) ||
			!("text" in previsao)
		)
			continue;
		const textoFormatado: unknown = previsao.text;
		const texto: unknown =
			typeof textoFormatado === "object" && textoFormatado !== null && "text" in textoFormatado ?
				textoFormatado.text
			:	undefined;
		if (typeof previsao.placeId === "string" && typeof texto === "string")
			dados.push({ id: previsao.placeId, texto });
	}
	return dados;
}

/**
 * Asks Google Places (New) for address suggestions, or for the parts of a chosen suggestion.
 * The key goes only in a header, never in the URL; the session groups one search for billing.
 *
 * @param pedido - Typed text or chosen place, with the search session.
 * @param chave - Server key with the Places API (New) enabled.
 * @param buscar - Sends the request; `fetch` by default.
 *
 * @returns The suggestions or address parts, or the status and message to answer with.
 */
export async function consultarSugestoes(
	pedido: PedidoSugestao,
	chave: string,
	buscar: BuscarGoogle = fetch,
): Promise<ResultadoSugestao> {
	const detalhe = "placeId" in pedido;
	const url =
		detalhe ?
			`https://places.googleapis.com/v1/places/${encodeURIComponent(pedido.placeId)}?languageCode=pt-BR&sessionToken=${encodeURIComponent(pedido.sessao)}`
		:	"https://places.googleapis.com/v1/places:autocomplete";
	try {
		const resposta = await buscar(url, {
			method: detalhe ? "GET" : "POST",
			headers: {
				"Content-Type": "application/json",
				"X-Goog-Api-Key": chave,
				"X-Goog-FieldMask":
					detalhe ?
						"addressComponents,formattedAddress"
					:	"suggestions.placePrediction.placeId,suggestions.placePrediction.text.text",
			},
			...(detalhe ?
				{}
			:	{
					body: JSON.stringify({
						input: pedido.texto.trim(),
						includedRegionCodes: ["br"],
						languageCode: "pt-BR",
						sessionToken: pedido.sessao,
					}),
				}),
			signal: AbortSignal.timeout(8000),
		});
		if (!resposta.ok)
			return {
				ok: false,
				status: 502,
				mensagem:
					resposta.status === 403 ?
						"Habilite a Places API (New) e permita seu uso na chave do servidor para ativar sugestões."
					:	"Sugestões indisponíveis. Você pode preencher o endereço manualmente.",
			};
		const corpo: unknown = await resposta.json();
		if (!detalhe) return { ok: true, dados: previsoes(corpo) };
		const componentes =
			typeof corpo === "object" && corpo !== null && "addressComponents" in corpo ?
				corpo.addressComponents
			:	[];
		return { ok: true, dados: { endereco: componentesEndereco(componentes) } };
	} catch {
		return {
			ok: false,
			status: 502,
			mensagem: "Não foi possível consultar as sugestões. Preencha manualmente ou tente novamente.",
		};
	}
}

const limiteSugestoes = limitePorMinuto(60);

/**
 * Sugestões de endereço enquanto o usuário digita, ou as partes do endereço escolhido. A chave
 * fica só no servidor (`GOOGLE_PLACES_API_KEY`, ou a de geocodificação); cada usuário tem um
 * limite por minuto.
 *
 * @param usuario - Quem busca.
 * @param entrada - Texto digitado ou lugar escolhido, com a sessão de busca.
 * @param buscar - Envia a consulta; `fetch` por padrão.
 *
 * @returns As sugestões ou as partes do endereço, ou o status e a mensagem a responder.
 */
export async function sugerirEnderecos(
	usuario: Usuario,
	entrada: unknown,
	buscar: BuscarGoogle = fetch,
): Promise<ResultadoSugestao> {
	exigirPerfil(usuario, ...EQUIPE);
	const pedido = addressSuggestionInput.safeParse(entrada);
	if (!pedido.success) return { ok: false, status: 400, mensagem: "Busca de endereço inválida." };
	if (!limiteSugestoes(usuario.id))
		return { ok: false, status: 429, mensagem: "Aguarde antes de buscar outro endereço." };
	const chave = process.env.GOOGLE_PLACES_API_KEY || process.env.GOOGLE_GEOCODING_API_KEY;
	if (!chave)
		return {
			ok: false,
			status: 503,
			mensagem: "Configure a Places API (New) para ativar as sugestões de endereço.",
		};
	return consultarSugestoes(pedido.data, chave, buscar);
}
