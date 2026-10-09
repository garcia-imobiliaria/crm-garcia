import type {
	ArchiveEventRecord,
	ContactSnapshot,
	DeletionRequestRecord,
	EditRequestRecord,
	FeatureRecord,
	FormOptions,
	PhotoRecord,
	PropertyDetails,
	PropertyStatus,
	PropertySnapshotJson,
	Purpose,
	ContactRole,
	RequestStatus,
	SessionUser,
} from "@crm/shared";

/** Logged-in user as the panel shows it. */
export type Usuario = SessionUser & { ativo?: boolean; criado_em?: string };

export type StatusImovel = PropertyStatus;

/** Business modality, as stored (`venda`, `aluguel_temporada`, ...). */
export type Finalidade = Purpose;

export type Foto = PhotoRecord;

/** Complementary data stored in `imoveis.dados_complementares`. */
export type DadosComplementares = PropertyDetails;

/** Property as lists and forms receive it. */
export type Imovel = PropertySnapshotJson;

export type PapelContato = ContactRole;

/** Contact as the forms and cards receive it. */
export type Contato = ContactSnapshot;

export type Caracteristica = FeatureRecord;

export type StatusSolicitacao = RequestStatus;

export type SolicitacaoEdicao = EditRequestRecord;

export type SolicitacaoExclusao = DeletionRequestRecord;

export type EventoArquivo = ArchiveEventRecord;

export interface Coordenada {
	lat: number;
	lng: number;
}

/** Parâmetros de busca de uma página do App Router. */
export type ParametrosBusca = Record<string, string | string[] | undefined>;

/** Contato como listado nas opções de vínculo (sem papéis nem documentos). */
export type ContatoOpcao = FormOptions["contatos"][number];

/** Opções de vínculo devolvidas por `/opcoes-cadastro`. */
export type OpcoesCadastro = FormOptions;

/** Imóvel exibido na vitrine pública. */

/**
 * Property as the public showcase receives it. The showcase still reads its own endpoint
 * (moved to contracts in T14), so the fields it always required stay required here.
 */
export type ImovelVitrine = Imovel & {
	tipo_imovel: string;
	finalidade: string;
	fotos: Foto[];
	caracteristicas: string[];
};

/** Detalhe público: inclui a região aproximada para o mapa. */
export type ImovelDetalheVitrine = ImovelVitrine & { regiao?: RegiaoVitrine };

export interface RegiaoVitrine {
	codigo: string;
	quantidade: number;
	bairros: string[];
	lat: number;
	lng: number;
	raio: number;
}

export interface RespostaVitrine {
	dados: ImovelVitrine[];
	total: number;
	page: number;
	paginas: number;
	tipos?: string[];
	regioes?: RegiaoVitrine[];
}

export interface DetalheVitrine {
	dados: ImovelDetalheVitrine;
}
