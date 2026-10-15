import type * as z from "zod";
import type {
	showcaseDetailResponse,
	showcaseListResponse,
	showcaseRegion,
	showcaseRegionGroup,
} from "@crm/shared";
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

/** Status of a property (`disponivel`, `reservado`, `vendido`, ...). */
export type StatusImovel = PropertyStatus;

/** Business modality, as stored (`venda`, `aluguel_temporada`, ...). */
export type Finalidade = Purpose;

/** Photo of a property gallery. */
export type Foto = PhotoRecord;

/** Complementary data stored in `imoveis.dados_complementares`. */
export type DadosComplementares = PropertyDetails;

/** Property as lists and forms receive it. */
export type Imovel = PropertySnapshotJson;

/** Role of a contact (owner, tenant, broker, ...). */
export type PapelContato = ContactRole;

/** Contact as the forms and cards receive it. */
export type Contato = ContactSnapshot;

/** Feature of the catalog. */
export type Caracteristica = FeatureRecord;

/** Status of an edit or deletion request. */
export type StatusSolicitacao = RequestStatus;

/** Edit request with the proposed changes. */
export type SolicitacaoEdicao = EditRequestRecord;

/** Deletion request of a property. */
export type SolicitacaoExclusao = DeletionRequestRecord;

/** Archive event with its property snapshot. */
export type EventoArquivo = ArchiveEventRecord;

/** Latitude and longitude in degrees. */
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

/** Página da vitrine pública (`GET /publico/imoveis`), conforme o contrato da API. */
export type RespostaVitrine = z.infer<typeof showcaseListResponse>;

/** Imóvel exibido na vitrine pública: só os campos que a API publica. */
export type ImovelVitrine = RespostaVitrine["dados"][number];

/** Detalhe de um imóvel da vitrine pública (`GET /publico/imoveis/:id`). */
export type DetalheVitrine = z.infer<typeof showcaseDetailResponse>;

/** Região aproximada do mapa público; a listagem acrescenta a contagem e os bairros. */
export type RegiaoVitrine = z.infer<typeof showcaseRegion> &
	Partial<Pick<z.infer<typeof showcaseRegionGroup>, "quantidade" | "bairros">>;
