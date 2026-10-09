import type {
	Contato,
	ContatoOpcao,
	DadosComplementares,
	EventoArquivo,
	Foto,
	Imovel,
} from "@/lib/tipos";
import type { RespostaPaginada } from "@crm/shared";

/** Mensagem legível de um erro capturado, com texto padrão quando não for um `Error`. */
export function mensagemDeErro(erro: unknown, padrao = "Não foi possível concluir a operação.") {
	return erro instanceof Error ? erro.message || padrao : padrao;
}

/** Foto exibida na galeria; fotos do Arquivo podem vir só como URL. */
export type FotoGaleria = Pick<Foto, "url"> & { id?: string | number };

export type LimitesMapa = google.maps.LatLngBoundsLiteral;

export type CaracteristicaDetalhe = { codigo: string; nome: string; categoria: string };

export type ComparacaoMercado = Record<string, number | string | null | undefined>;

export type DocumentoImovel = { id: string; nome: string; tipo: string; criado_em: string };

export type QualidadeDocumental = { percentual: number; aplicaveis: string[] };

export type Proprietario = { id: string; nome: string; percentual: number | string | null };

export type FechamentoImovel = {
	id: string;
	data_evento: string;
	modalidade: "venda" | "aluguel";
	valor_venda?: number | string | null;
	valor_aluguel?: number | string | null;
	comissao?: number | string | null;
};

export type DadosComplementaresDetalhe = DadosComplementares & {
	aceita_permuta?: boolean;
	orientacao_solar?: string;
	proximidades?: string[];
	taxas_extras?: number | string | null;
};

/** Imóvel como a API o devolve na ficha, no catálogo e no Arquivo. */
export type ImovelCompleto = Imovel & {
	dados_complementares?: DadosComplementaresDetalhe | null;
	fotos?: Foto[];
	foto_capa?: string | null;
	data_evento?: string;
	origem?: string;
	tem_placa?: boolean;
	valor_referencia_venda?: number | string | null;
	comparacoes?: Record<string, ComparacaoMercado>;
	caracteristicas_detalhes?: CaracteristicaDetalhe[];
	qualidade?: { percentual: number; pendencias: { codigo: string; nome: string }[] };
	historico?: { criado_em: string; campos: string[] }[];
	fechamentos?: FechamentoImovel[];
	documentos?: DocumentoImovel[];
	qualidade_documental?: QualidadeDocumental;
	acesso_documentos?: boolean;
	pode_baixar_contrato?: boolean;
	responsaveis?: { corretor?: string | null; captador?: string | null };
	proprietarios?: Proprietario[];
};

/** Campos de endereço e coordenadas usados pelo mapa e pela geocodificação. */
export type PontoEndereco = {
	latitude?: number | string | null;
	longitude?: number | string | null;
	logradouro?: string | null;
	numero?: string | null;
	complemento?: string | null;
	numero_apartamento?: string | null;
	nome_condominio?: string | null;
	bairro?: string | null;
	cidade?: string | null;
	estado?: string | null;
	cep?: string | null;
};

export type CaracteristicaCatalogo = {
	codigo: string;
	nome: string;
	categoria: string;
	grupo: string;
	grupos_tipo: string[];
	ativo: boolean;
};

export type TipoImovelCatalogo = { valor: string; grupo?: string };

export type CatalogoCaracteristicas = {
	tipos: TipoImovelCatalogo[];
	dados: CaracteristicaCatalogo[];
};

export type RegistroArquivo = Omit<EventoArquivo, "dados" | "criado_em"> & {
	criado_em: string;
	dados: ImovelCompleto;
	reaberto_imovel_id?: string | null;
	reaberto_em?: string | null;
};

export type ResultadoCatalogo = Partial<RespostaPaginada<ImovelCompleto>> & {
	sucesso: boolean;
	page: number;
	total_paginas: number;
	erros?: string[];
	mensagem?: string;
};

export type ContatoFicha = Contato & {
	papeis_efetivos: string[];
	conflitos: string[];
	imoveis: {
		id: string;
		titulo?: string | null;
		tipo_imovel?: string | null;
		codigo_referencia?: string | null;
		bairro?: string | null;
		cidade?: string | null;
		papeis: string[];
	}[];
	historico: { id: string; criado_em: string; texto?: string | null; campos: string[] }[];
	criado_em: string;
	atualizado_em: string;
};

export type ImovelOpcao = {
	id: string;
	titulo?: string | null;
	tipo_imovel?: string | null;
	codigo_referencia?: string | null;
};

export type ImovelGrupoOlx = {
	id: string;
	codigo: string;
	titulo?: string | null;
	transacao: "Sale/Rent" | "For Sale" | "For Rent";
	erros: string[];
	avisos: string[];
	mapeamento: { codigo: string; nome: string; categoria: string; destino?: string | null }[];
};

export type DadosGrupoOlx = {
	imoveis: ImovelGrupoOlx[];
	ignorados: number;
	erros: string[];
	exportavel: boolean;
	xml?: string;
};

export type VinculoProprietario = { id: string; percentual: number | null };

/** Dados complementares em edição no formulário do imóvel. */
export type DadosComplementaresForm = Record<string, unknown> & {
	uso?: string;
	etapa?: string;
	proprietarios?: VinculoProprietario[];
	corretores?: string[];
	captador_contato_id?: string | null;
	proximidades?: string[];
	chave_local?: string;
	observacoes_internas?: string;
};

export type OpcoesVinculos = { contatos?: ContatoOpcao[]; imoveis?: ImovelOpcao[] };

/** Dados da resposta de uma gravação; falha quando a API não os devolve. */
export function dadosDaResposta<T>(resposta: { dados?: T } | null | undefined): T {
	if (resposta?.dados === undefined) throw new Error("A API não devolveu os dados esperados.");
	return resposta.dados;
}
