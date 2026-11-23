import { componentesEndereco } from "@crm/domain/src/enderecos/sugestoesEndereco";

import { usuarioDe } from "./erros";

import type { Request, Response } from "express";

interface Limite {
	n: number;
	ate: number;
}
interface RespostaGeocodificacao {
	results?: {
		partialMatch?: boolean;
		types?: string[];
		granularity?: string;
		location?: { latitude: number; longitude: number };
		addressComponents?: unknown;
	}[];
}
const limites = new Map<string, Limite>();

/**
 * POST /geocodificacao: converte um endereço em coordenadas pelo Google Geocoding e devolve as
 * partes do endereço encontrado.
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 *
 * @returns A resposta enviada.
 */
async function localizar(req: Request, res: Response) {
	const usuario = usuarioDe(req);
	const endereco = req.body?.endereco;
	if (typeof endereco !== "string" || endereco.trim().length < 10 || endereco.length > 600)
		return res
			.status(400)
			.json({ sucesso: false, mensagem: "Informe um endereço completo, com cidade e UF." });
	const chave = process.env.GOOGLE_GEOCODING_API_KEY;
	if (!chave)
		return res
			.status(503)
			.json({ sucesso: false, mensagem: "Geocodificação ainda não configurada na API local." });
	const agora = Date.now();
	for (const [id, limite] of limites) if (limite.ate <= agora) limites.delete(id);
	const id = usuario.id,
		limite: Limite = limites.get(id) ?? { n: 0, ate: agora + 60000 };
	if (limite.n >= 20)
		return res
			.status(429)
			.json({ sucesso: false, mensagem: "Aguarde um minuto antes de buscar outro endereço." });
	limite.n++;
	limites.set(id, limite);
	try {
		const resposta = await fetch(
			`https://geocode.googleapis.com/v4/geocode/address/${encodeURIComponent(endereco.trim())}?languageCode=pt-BR`,
			{ headers: { "X-Goog-Api-Key": chave }, signal: AbortSignal.timeout(10000) },
		);
		const dados = (await resposta.json()) as RespostaGeocodificacao;
		if (!resposta.ok)
			return res.status(502).json({
				sucesso: false,
				mensagem:
					resposta.status === 429 ?
						"Cota de teste do Google atingida. Tente mais tarde ou ajuste o ponto manualmente."
					:	"O Google recusou a consulta. Confira a chave e a Geocoding API.",
			});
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
			return res.status(422).json({
				sucesso: false,
				mensagem:
					"Endereço não localizado com precisão. Confira o número ou ajuste o ponto no mapa.",
			});
		return res.json({
			sucesso: true,
			dados: {
				endereco: componentesEndereco(resultado.addressComponents),
				ponto: { lat: ponto.latitude, lng: ponto.longitude },
				aproximado: resultado.granularity !== "ROOFTOP",
			},
		});
	} catch {
		return res.status(502).json({
			sucesso: false,
			mensagem:
				"A consulta ao Google não foi concluída. Tente novamente ou marque o ponto manualmente.",
		});
	}
}
export { localizar };
