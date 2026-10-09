import type { PoolClient } from "pg";

/** Perfis de acesso aceitos pela constraint `usuarios_perfil_check`. */
export type Perfil = "administrador" | "gerente" | "corretor" | "marketing" | "financeiro";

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

/** Conteúdo livre (JSONB) de `imoveis.dados_complementares`. */
export interface DadosComplementares {
	uso?: string | null;
	proprietarios?: ProprietarioVinculado[];
	corretores?: string[];
	captador_contato_id?: string | null;
	proprietario_id?: string | null;
	captador_id?: string | null;
	corretor_id?: string | null;
	salas?: number | null;
	cozinhas?: number | null;
	varandas?: number | null;
	areas_servico?: number | null;
	dependencias?: number | null;
	area_construida?: number | null;
	area_terreno?: number | null;
	proximidades?: string[];
	orientacao_solar?: string | null;
	etapa?: string | null;
	[campo: string]: unknown;
}

/** Linha de `imoveis`; só as colunas conhecidas são tipadas, as demais ficam em `unknown`. */
export interface Imovel {
	id: string;
	codigo_referencia: string | null;
	titulo: string | null;
	descricao: string | null;
	tipo_imovel: string | null;
	finalidade: string;
	status: string;
	ativo: boolean | null;
	cep: string | null;
	logradouro: string | null;
	numero: string | null;
	complemento: string | null;
	bairro: string | null;
	cidade: string | null;
	estado: string | null;
	latitude: Numerico;
	longitude: Numerico;
	quartos: number | null;
	suites: number | null;
	banheiros: number | null;
	vagas_garagem: number | null;
	area_util: Numerico;
	area_total: Numerico;
	valor_venda: Numerico;
	valor_aluguel: Numerico;
	valor_temporada: Numerico;
	valor_condominio: Numerico;
	valor_iptu: Numerico;
	em_condominio: boolean | null;
	destaque: boolean;
	visivel_corretores: boolean;
	criado_por: string | null;
	dados_complementares: DadosComplementares | null;
	[campo: string]: unknown;
}

/** Alterações aceitas para um imóvel (criação completa ou edição parcial). */
export type DadosImovel = Partial<Imovel> & {
	caracteristicas?: string[];
	fotos?: string[];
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
