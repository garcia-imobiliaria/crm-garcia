import type { NextFunction, Request, Response } from "express";

// Limite local ao processo; em múltiplas instâncias, configurar também no proxy.
interface OpcoesLimitador {
	max?: number;
	janela?: number;
	agora?: () => number;

	/** O que se conta: o IP de quem pede, por padrão; outra chave (um link, uma conta) conta à parte. */
	chave?: (req: Request) => string;

	/** Mensagem da resposta 429. */
	mensagem?: string;
}

/**
 * Cria um middleware que limita as requisições por chave (o IP, por padrão) numa janela de tempo,
 * respondendo 429. Serve ao login e às rotas públicas da ficha cadastral.
 *
 * @param opcoes - Opções do limitador; todas têm padrão.
 * @param opcoes.max - Requisições aceitas por chave na janela.
 * @param opcoes.janela - Duração da janela, em milissegundos.
 * @param opcoes.agora - Relógio (os testes trocam).
 * @param opcoes.chave - O que se conta: o IP, por padrão.
 * @param opcoes.mensagem - Mensagem da resposta 429.
 *
 * @returns O middleware.
 */
function criarLimitador({
	max = 20,
	janela = 15 * 60 * 1000,
	agora = Date.now,
	chave: chaveDe = (req) => req.ip ?? "",
	mensagem = "Muitas tentativas de login. Aguarde alguns minutos.",
}: OpcoesLimitador = {}) {
	const tentativas = new Map<string, { total: number; ate: number }>();
	return (req: Request, res: Response, next: NextFunction) => {
		const tempo = agora();
		for (const [chave, item] of tentativas) if (item.ate <= tempo) tentativas.delete(chave);
		const chave = chaveDe(req);
		const item = tentativas.get(chave) ?? { total: 0, ate: tempo + janela };
		if (item.total >= max) {
			res.set("Retry-After", String(Math.ceil((item.ate - tempo) / 1000)));
			return res.status(429).json({ sucesso: false, mensagem });
		}
		item.total++;
		tentativas.set(chave, item);
		next();
	};
}
export default criarLimitador;
