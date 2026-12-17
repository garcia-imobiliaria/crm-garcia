// Geocodificação: endereço em coordenadas pelo Google Geocoding (v4), com as partes do endereço.
import { EQUIPE, exigirPerfil } from "../acesso/perfis";

import { componentesEndereco } from "./sugestoesEndereco";

import type { AddressComponents } from "@crm/shared";

import type { Usuario } from "../comum/tipos";

import type { BuscarGoogle } from "./sugestoesEndereco";

/** Corpo da resposta do Google Geocoding que a consulta lê. */
interface RespostaGeocodificacao {
	results?: {
		partialMatch?: boolean;
		types?: string[];
		granularity?: string;
		location?: { latitude: number; longitude: number };
		addressComponents?: unknown;
	}[];
}

/** Ponto e partes do endereço encontrado, ou o status e a mensagem a responder. */
export type ResultadoGeocodificacao =
	| {
			ok: true;
			dados: {
				endereco: AddressComponents;
				ponto: { lat: number; lng: number };
				aproximado: boolean;
			};
	  }
	| { ok: false; status: number; mensagem: string };

/**
 * Localiza um endereço completo. Só aceita um único resultado preciso (rua, prédio ou unidade).
 *
 * @param usuario - Quem consulta.
 * @param endereco - Endereço completo, com cidade e UF.
 * @param chave - Chave do servidor com a Geocoding API.
 * @param buscar - Envia a consulta; `fetch` por padrão.
 *
 * @returns O ponto e as partes do endereço, ou o status e a mensagem a responder.
 */
export async function geocodificar(
	usuario: Usuario,
	endereco: string,
	chave: string,
	buscar: BuscarGoogle = fetch,
): Promise<ResultadoGeocodificacao> {
	exigirPerfil(usuario, ...EQUIPE);
	try {
		const resposta = await buscar(
			`https://geocode.googleapis.com/v4/geocode/address/${encodeURIComponent(endereco.trim())}?languageCode=pt-BR`,
			{ headers: { "X-Goog-Api-Key": chave }, signal: AbortSignal.timeout(10000) },
		);
		const dados = (await resposta.json()) as RespostaGeocodificacao;
		if (!resposta.ok)
			return {
				ok: false,
				status: 502,
				mensagem:
					resposta.status === 429 ?
						"Cota de teste do Google atingida. Tente mais tarde ou ajuste o ponto manualmente."
					:	"O Google recusou a consulta. Confira a chave e a Geocoding API.",
			};
		const resultado = dados.results?.[0],
			ponto = resultado?.location;
		if (
			dados.results?.length !== 1 ||
			resultado?.partialMatch ||
			!resultado?.types?.some((tipo) =>
				["street_address", "premise", "subpremise"].includes(tipo),
			) ||
			!ponto ||
			!Number.isFinite(ponto.latitude) ||
			!Number.isFinite(ponto.longitude) ||
			Math.abs(ponto.latitude) > 90 ||
			Math.abs(ponto.longitude) > 180
		)
			return {
				ok: false,
				status: 422,
				mensagem:
					"Endereço não localizado com precisão. Confira o número ou ajuste o ponto no mapa.",
			};
		return {
			ok: true,
			dados: {
				endereco: componentesEndereco(resultado.addressComponents),
				ponto: { lat: ponto.latitude, lng: ponto.longitude },
				aproximado: resultado.granularity !== "ROOFTOP",
			},
		};
	} catch {
		return {
			ok: false,
			status: 502,
			mensagem:
				"A consulta ao Google não foi concluída. Tente novamente ou marque o ponto manualmente.",
		};
	}
}
