import { geocodificar } from "@crm/domain/src/enderecos/geocodificacao";

import { tratarErroDominio, usuarioDe } from "./erros";

import type { NextFunction, Request, Response } from "express";

interface Limite {
	n: number;
	ate: number;
}
const limites = new Map<string, Limite>();

/**
 * POST /geocodificacao: converte um endereço em coordenadas pelo Google Geocoding e devolve as
 * partes do endereço encontrado.
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados ao tratador do Express.
 *
 * @returns A resposta enviada, ou nada quando o erro já foi tratado.
 */
async function localizar(req: Request, res: Response, next: NextFunction) {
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
		const resultado = await geocodificar(usuario, endereco, chave);
		if (!resultado.ok)
			return res.status(resultado.status).json({ sucesso: false, mensagem: resultado.mensagem });
		return res.json({ sucesso: true, dados: resultado.dados });
	} catch (erro) {
		tratarErroDominio(erro, res, next);
		return;
	}
}
export { localizar };
