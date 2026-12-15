import { verificar } from "@crm/domain/src/armazenamento/servico";

import type { Request, Response } from "express";

/**
 * GET /health/armazenamento: grava, lê e apaga um objeto de teste no armazenamento do ambiente.
 * O workflow das prévias chama depois de publicar; a API fica atrás da proteção da Vercel. A
 * falha responde 503 sem detalhes, que vão para o log.
 *
 * @param req - Requisição HTTP.
 * @param res - Resposta HTTP.
 */
export async function armazenamento(req: Request, res: Response) {
	try {
		res.json({ sucesso: true, ...(await verificar()) });
	} catch (erro) {
		console.error("Verificação do armazenamento falhou:", erro);
		res.status(503).json({ sucesso: false, mensagem: "O armazenamento não respondeu." });
	}
}
