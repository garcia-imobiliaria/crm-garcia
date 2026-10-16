import { componentesEndereco } from "../services/sugestoesEndereco";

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
	for (const [id, v] of limites) if (v.ate <= agora) limites.delete(id);
	const id = usuario.id,
		v: Limite = limites.get(id) ?? { n: 0, ate: agora + 60000 };
	if (v.n >= 20)
		return res
			.status(429)
			.json({ sucesso: false, mensagem: "Aguarde um minuto antes de buscar outro endereço." });
	v.n++;
	limites.set(id, v);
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
		const r = dados.results?.[0],
			p = r?.location;
		if (
			dados.results?.length !== 1 ||
			r?.partialMatch ||
			!r?.types?.some((t) => ["street_address", "premise", "subpremise"].includes(t)) ||
			!p ||
			!Number.isFinite(p.latitude) ||
			!Number.isFinite(p.longitude) ||
			Math.abs(p.latitude) > 90 ||
			Math.abs(p.longitude) > 180
		)
			return res.status(422).json({
				sucesso: false,
				mensagem:
					"Endereço não localizado com precisão. Confira o número ou ajuste o ponto no mapa.",
			});
		return res.json({
			sucesso: true,
			dados: {
				endereco: componentesEndereco(r.addressComponents),
				ponto: { lat: p.latitude, lng: p.longitude },
				aproximado: r.granularity !== "ROOFTOP",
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
