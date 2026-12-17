import { consultarSugestoes } from "@crm/domain/src/enderecos/sugestoesEndereco";
import { addressSuggestionInput } from "@crm/shared";

import { tratarErroDominio, usuarioDe } from "./erros";

import type { NextFunction, Request, Response } from "express";

/** Buscas feitas por um usuário na janela atual de um minuto. */
interface Limite {
	n: number;
	ate: number;
}
const limites = new Map<string, Limite>();
const LIMITE_POR_MINUTO = 60;

/**
 * POST /enderecos/sugestoes: sugestões de endereço do Google enquanto o usuário digita, ou as
 * partes do endereço escolhido. A chave fica só no servidor; cada usuário tem limite por minuto.
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 * @param next - Encaminha erros inesperados ao tratador do Express.
 *
 * @returns A resposta enviada, ou nada quando o erro já foi tratado.
 */
async function buscar(req: Request, res: Response, next: NextFunction) {
	const usuario = usuarioDe(req);
	const pedido = addressSuggestionInput.safeParse(req.body);
	if (!pedido.success)
		return res.status(400).json({ sucesso: false, mensagem: "Busca de endereço inválida." });
	const agora = Date.now();
	for (const [id, limite] of limites) if (limite.ate < agora) limites.delete(id);
	const limite: Limite = limites.get(usuario.id) ?? { n: 0, ate: agora + 60000 };
	if (++limite.n > LIMITE_POR_MINUTO)
		return res
			.status(429)
			.json({ sucesso: false, mensagem: "Aguarde antes de buscar outro endereço." });
	limites.set(usuario.id, limite);
	const chave = process.env.GOOGLE_PLACES_API_KEY || process.env.GOOGLE_GEOCODING_API_KEY;
	if (!chave)
		return res.status(503).json({
			sucesso: false,
			mensagem: "Configure a Places API (New) para ativar as sugestões de endereço.",
		});
	try {
		const resultado = await consultarSugestoes(usuario, pedido.data, chave);
		if (!resultado.ok)
			return res.status(resultado.status).json({ sucesso: false, mensagem: resultado.mensagem });
		return res.json({ sucesso: true, dados: resultado.dados });
	} catch (erro) {
		tratarErroDominio(erro, res, next);
		return;
	}
}
export { buscar };
