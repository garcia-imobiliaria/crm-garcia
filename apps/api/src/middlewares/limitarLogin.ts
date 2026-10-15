import type { NextFunction, Request, Response } from "express";

// Limite local ao processo; em múltiplas instâncias, configurar também no proxy.
interface OpcoesLimitador {
	max?: number;
	janela?: number;
	agora?: () => number;
}

/** Cria um middleware que limita tentativas de login por IP numa janela de tempo, respondendo 429. */
function criarLimitador({
	max = 20,
	janela = 15 * 60 * 1000,
	agora = Date.now,
}: OpcoesLimitador = {}) {
	const tentativas = new Map<string, { total: number; ate: number }>();
	return (req: Request, res: Response, next: NextFunction) => {
		const tempo = agora();
		for (const [chave, item] of tentativas) if (item.ate <= tempo) tentativas.delete(chave);
		const chave = req.ip ?? "";
		const item = tentativas.get(chave) ?? { total: 0, ate: tempo + janela };
		if (item.total >= max) {
			res.set("Retry-After", String(Math.ceil((item.ate - tempo) / 1000)));
			return res
				.status(429)
				.json({ sucesso: false, mensagem: "Muitas tentativas de login. Aguarde alguns minutos." });
		}
		item.total++;
		tentativas.set(chave, item);
		next();
	};
}
export default criarLimitador;
