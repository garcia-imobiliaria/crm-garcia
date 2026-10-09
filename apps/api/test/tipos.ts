// Tipos compartilhados pelos testes de integração e pelo smoke web.

/** Envelope das respostas JSON da API; `T` é o tipo de `dados`. */
export interface Resposta<T = Item> {
	sucesso: boolean;
	dados: T;
	mensagem?: string;
	total: number;
	total_paginas: number;
	page: number;
	pendente: boolean;
	evento_id: string;
	token: string;
	solicitacao_id: string;
	regioes: Item[];
	contatos: Item[];
	imoveis: Item[];
}
export interface Foto {
	id: string;
	url: string;
	titulo: string | null;
	ordem: number;
	is_capa: boolean;
}

/**
 * Recurso devolvido pela API (imóvel, contato, solicitação, evento do arquivo...).
 * Declara só os campos que os testes leem; os demais ficam em `unknown`.
 */
export interface Item {
	[campo: string]: unknown;
	id: string;
	codigo: string;
	codigo_referencia: string;
	status: string;
	finalidade: string;
	cidade: string;
	atualizado_em: string;
	telefone: string;
	cpf: string;
	categoria: string;
	conjuge_nome: string;
	solicitado_por: string;
	revisado_por: string;
	imovel_id: string | null;
	reaberto_imovel_id: string;
	texto: string;
	xml?: string;
	exportavel: boolean;
	em_condominio: boolean;
	fotos: Foto[];
	historico: Item[];
	fechamentos: Item[];
	proprietarios: Item[];
	documentos: Item[];
	imoveis: Item[];
	caracteristicas: string[];
	caracteristicas_detalhes: Item[];
	campos: string[];
	erros: string[];
	papeis: string[];
	responsaveis: Record<string, string | null>;
	comparacoes: Record<string, Record<string, number>>;
	dados_complementares: Record<string, unknown>;
	qualidade_documental: { percentual: number };
	regiao: { codigo: string };
	base: Item;
	dados: Item;
}

/** Objeto JSON livre usado como corpo de requisição. */
export type Registro = Record<string, unknown>;
