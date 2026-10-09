/** Envelope padrão das respostas da API. */
export type Resposta<T> = { sucesso: boolean; dados?: T; mensagem?: string; erros?: string[] };

/** Resposta paginada da API. */
export type RespostaPaginada<T> = {
	sucesso: boolean;
	dados: T[];
	total: number;
	page: number;
	total_paginas: number;
};

export type Perfil = "administrador" | "gerente" | "corretor" | "marketing" | "financeiro";

export type Usuario = {
	id: string;
	nome: string;
	email: string;
	perfil: Perfil;
	ativo?: boolean;
	criado_em?: string;
};

export type StatusImovel = "disponivel" | "reservado" | "alugado" | "vendido" | "inativo";

/** Combinações de venda, aluguel e temporada separadas por "_". */
export type Finalidade = string;

export type Foto = {
	id: string;
	imovel_id?: string;
	url: string;
	titulo?: string | null;
	ordem?: number;
	is_capa?: boolean;
};

/** Campos complementares da ficha do imóvel, guardados em JSONB. */
export type DadosComplementares = Record<string, unknown> & {
	area_terreno?: number | string | null;
	area_construida?: number | string | null;
};

export type Imovel = {
	id: string;
	codigo_referencia?: string | null;
	titulo?: string | null;
	descricao?: string | null;
	tipo_imovel: string;
	finalidade: Finalidade;
	status: StatusImovel;
	ativo?: boolean | null;
	cep?: string | null;
	logradouro?: string | null;
	numero?: string | null;
	complemento?: string | null;
	numero_apartamento?: string | null;
	andar?: number | null;
	bairro?: string | null;
	cidade?: string | null;
	estado?: string | null;
	nome_condominio?: string | null;
	latitude?: number | string | null;
	longitude?: number | string | null;
	valor_venda?: number | string | null;
	valor_aluguel?: number | string | null;
	valor_temporada?: number | string | null;
	valor_condominio?: number | string | null;
	valor_iptu?: number | string | null;
	area_util?: number | string | null;
	area_total?: number | string | null;
	area_terreno?: number | string | null;
	quartos?: number | null;
	suites?: number | null;
	banheiros?: number | null;
	vagas_garagem?: number | null;
	mobiliado?: boolean | null;
	aceita_pet?: boolean | null;
	em_condominio?: boolean | null;
	ano_construcao?: number | null;
	publicado_site?: boolean;
	publicar_portais?: boolean;
	destaque?: boolean;
	visivel_corretores?: boolean;
	exclusividade_captacao?: boolean;
	exclusividade_venda?: boolean;
	dados_complementares?: DadosComplementares | null;
	criado_por?: string | null;
	criado_em?: string;
	atualizado_em?: string;
	fotos?: Foto[];
	caracteristicas?: string[];
};

export type PapelContato =
	| "lead"
	| "proprietario"
	| "inquilino"
	| "fiador"
	| "corretor"
	| "captador"
	| "comprador"
	| "interessado"
	| "outro";

export type Contato = {
	id: string;
	nome: string;
	tipo_pessoa?: "fisica" | "juridica";
	telefone?: string | null;
	email?: string | null;
	cpf?: string | null;
	cnpj?: string | null;
	rg?: string | null;
	conjuge_nome?: string | null;
	papeis: PapelContato[];
	conflitos?: string[];
	criado_por?: string | null;
	criado_em?: string;
	atualizado_em?: string;
};

export type Caracteristica = {
	codigo: string;
	nome: string;
	categoria: string;
	grupo?: string;
	grupos_tipo?: string[];
	ordem?: number;
};

export type StatusSolicitacao = "pendente" | "aprovada" | "negada";

export type SolicitacaoEdicao = {
	id: string;
	imovel_id: string | null;
	titulo_imovel: string;
	solicitante: string;
	alteracoes: Record<string, unknown>;
	base: Record<string, unknown>;
	status: StatusSolicitacao;
	criado_em: string;
	revisor?: string | null;
	revisado_em?: string | null;
};

export type SolicitacaoExclusao = {
	id: string;
	imovel_id: string | null;
	codigo_referencia?: string | null;
	titulo_imovel: string;
	solicitante?: string;
	motivo?: string | null;
	status: StatusSolicitacao | string;
	criado_em: string;
	revisor?: string | null;
	revisado_em?: string | null;
};

export type EventoArquivo = {
	id: string;
	imovel_id: string | null;
	dados: Record<string, unknown>;
	data_evento: string;
	origem: "imobiliaria" | "concorrente" | "externo";
	comissao?: number | string | null;
	criado_por?: string;
	criado_em?: string;
};

export type Coordenada = { lat: number; lng: number };

/** Imóvel exibido na vitrine pública. */
export type ImovelVitrine = Imovel & { fotos: Foto[]; caracteristicas: string[] };

/** Detalhe público: inclui a região aproximada para o mapa. */
export type ImovelDetalheVitrine = ImovelVitrine & { regiao?: RegiaoVitrine };

export type RegiaoVitrine = {
	codigo: string;
	quantidade: number;
	bairros: string[];
	lat: number;
	lng: number;
	raio: number;
};

export type RespostaVitrine = {
	dados: ImovelVitrine[];
	total: number;
	page: number;
	paginas: number;
	tipos?: string[];
	regioes?: RegiaoVitrine[];
};

export type ConfigLogin = {
	pronto: boolean;
	termos: string | null;
	privacidade: string | null;
	versao: string;
	recuperacao: string;
	erro?: string;
};

/** Parâmetros de busca de uma página do App Router. */
export type ParametrosBusca = Record<string, string | string[] | undefined>;

/** Resposta de sucesso que sempre traz `dados`. */
export type RespostaDados<T> = { sucesso: boolean; dados: T };

/** Contato como listado nas opções de vínculo (sem papéis nem documentos). */
export type ContatoOpcao = Pick<
	Contato,
	"id" | "nome" | "telefone" | "email" | "conjuge_nome" | "tipo_pessoa"
>;

/** Opções de vínculo devolvidas por `/opcoes-cadastro`. */
export type OpcoesCadastro = {
	sucesso?: boolean;
	contatos: ContatoOpcao[];
	usuarios: Pick<Usuario, "id" | "nome">[];
	imoveis: Pick<Imovel, "id" | "titulo" | "tipo_imovel" | "codigo_referencia">[];
	cota_destaque: number | null;
};

export type DetalheVitrine = { dados: ImovelDetalheVitrine };
