import type { Request } from "express";

/**
 * Lê um parâmetro de rota obrigatório. As rotas que o usam já o declaram no
 * caminho, então a ausência indica erro de programação e vira erro 500.
 */
export function parametro(req: Request, nome: string): string {
	const valor = req.params[nome];
	if (valor === undefined) throw new Error(`Parâmetro de rota ausente: ${nome}`);
	return valor;
}

/**
 * Lê um parâmetro de rota que pode não existir, como em handlers compartilhados
 * entre criação (sem `:id`) e edição (com `:id`).
 */
export function parametroOpcional(req: Request, nome: string): string | undefined {
	return req.params[nome];
}
