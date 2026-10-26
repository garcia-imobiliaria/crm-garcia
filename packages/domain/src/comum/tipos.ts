import type { PoolClient } from "pg";

import type { schema } from "@crm/database";
import type { Perfil } from "@crm/shared";

/** Perfis de acesso aceitos pela constraint `usuarios_perfil_check`. */

/** Usuário autenticado anexado à requisição por `autenticar`. */
export interface Usuario {
	id: string;
	nome: string;
	email: string;
	perfil: Perfil;
}

/** Conexão ou cliente de transação do `pg`. */
export type Executor = Pick<PoolClient, "query">;

/** Valor `numeric` do PostgreSQL: o driver `pg` o devolve como texto. */
export type Numerico = string | number | null;

/** Contato ligado a um imóvel como proprietário, com sua participação. */
export interface ProprietarioVinculado {
	id: string;
	percentual: number;
}

/** Conteúdo (JSONB) de `imoveis.dados_complementares`; área do terreno, situação e proprietários ficam fora dele. */
export interface DadosComplementares {
	uso?: string | null;
	corretores?: string[];
	captador_contato_id?: string | null;
	captador_id?: string | null;
	corretor_id?: string | null;
	salas?: number | null;
	cozinhas?: number | null;
	varandas?: number | null;
	areas_servico?: number | null;
	dependencias?: number | null;
	area_construida?: number | null;
	proximidades?: string[];
	orientacao_solar?: string | null;
	[campo: string]: unknown;
}

/** Linha de `imoveis`, como o banco a devolve (colunas `numeric` em texto). */
export type Imovel = typeof schema.imoveis.$inferSelect;

/** Colunas de `imoveis`, com o tipo do Drizzle de cada uma. */
type ColunasImovel = typeof schema.imoveis._.columns;

/** Nomes das colunas `numeric` de `imoveis` (valores, áreas, medidas e coordenadas). */
type CampoNumerico = {
	[Coluna in keyof ColunasImovel]: ColunasImovel[Coluna]["_"]["columnType"] extends "PgNumeric" ?
		Coluna
	:	never;
}[keyof ColunasImovel];

/**
 * Colunas de `imoveis` com as `numeric` em número ou texto: o formulário validado traz números, a
 * linha do banco traz texto. As regras puras (qualidade, região, portais) aceitam os dois.
 */
export type CamposImovel = Omit<Imovel, CampoNumerico> & Record<CampoNumerico, Numerico>;

/** Alterações aceitas para um imóvel (criação completa ou edição parcial). */
export type DadosImovel = Partial<CamposImovel> & {
	caracteristicas?: string[];
	fotos?: string[];
	proprietarios?: ProprietarioVinculado[];
};

/** Característica do catálogo (`caracteristicas`). */
export interface Caracteristica {
	codigo: string;
	nome: string;
	categoria: string;
	grupo: string | null;
	grupos_tipo: string[];
	ativo: boolean;
	ordem: number;
}
