// Contratos compartilhados entre a API e o painel. Somente tipos e constantes; sem código de runtime específico de um app.

export const PERFIS = ["administrador", "gerente", "corretor", "marketing", "financeiro"] as const;

export type Perfil = (typeof PERFIS)[number];

/** Envelope das respostas da API. */
export type Resposta<T> = { sucesso: boolean; dados?: T; mensagem?: string; erros?: string[] };

/** Resposta paginada da API. */
export type RespostaPaginada<T> = {
	sucesso: boolean;
	dados: T[];
	total: number;
	page: number;
	total_paginas: number;
};
