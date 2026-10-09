// Shared contracts between the browser and the server: Zod schemas and their inferred types.
// Only schemas and constants; no Node, Bun or DOM APIs.
export * from "./contracts";

/**
 * Legacy envelope types still used by the web app and the test helpers. Removed in
 * the T01 follow-up, once every caller parses responses with the contracts above.
 */
export interface Resposta<T> {
	sucesso: boolean;
	dados?: T;
	mensagem?: string;
	erros?: string[];
}

/** Legacy paginated envelope type; see `Resposta`. */
export interface RespostaPaginada<T> {
	sucesso: boolean;
	dados: T[];
	total: number;
	page: number;
	total_paginas: number;
}
