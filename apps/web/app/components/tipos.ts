import type {
	ArchiveEventRecord,
	ContactDetail,
	DocumentRecord,
	FeatureCatalogResponse,
	FormOptionProperty,
	ListingQuality,
	MarketComparison,
	OlxFeedData,
	OlxListing,
	PropertyClosing,
	PropertyFile,
	PropertySnapshotJson,
} from "@crm/shared";

import type { EnderecoGeocodificacao } from "@/lib/geocodificacao";
import type { ContatoOpcao, Foto } from "@/lib/tipos";

/**
 * Mensagem legível de um erro capturado, com texto padrão quando não for um `Error`.
 *
 * @param erro - Caught value.
 * @param padrao - Message when the value is not an `Error` or has no message.
 *
 * @returns The message to show.
 */
export function mensagemDeErro(erro: unknown, padrao = "Não foi possível concluir a operação.") {
	return erro instanceof Error ? erro.message || padrao : padrao;
}

/** Foto exibida na galeria; fotos do Arquivo podem vir só como URL. */
export type FotoGaleria = Pick<Foto, "url"> & { id?: string | number };

/** Bounds of the map, as Google Maps expects them. */
export type LimitesMapa = google.maps.LatLngBoundsLiteral;

/** Feature shown on a property file. */
export interface CaracteristicaDetalhe {
	codigo: string;
	nome: string;
	categoria: string;
}

/** Market comparison for one modality. */
export type ComparacaoMercado = MarketComparison;

/** Document listed on a property file. */
export type DocumentoImovel = DocumentRecord;

/** Documentary completeness of a property. */
export interface QualidadeDocumental {
	percentual: number;
	aplicaveis: string[];
}

/** Owner shown on a property file. */
export interface Proprietario {
	id: string;
	nome: string;
	percentual?: number | string | null;
}

/** Closing shown on a property file. */
export type FechamentoImovel = PropertyClosing;

/** Quality score of a property file. */
export type QualidadeImovel = ListingQuality;

/** Complementary data of a property file. */
export type DadosComplementaresDetalhe = NonNullable<PropertyFile["dados_complementares"]>;

/** Property as the file, catalog and archive views receive it. */
export type ImovelCompleto = PropertyFile;

/** Address and coordinate fields used by the map and by geocoding. */
export type PontoEndereco = EnderecoGeocodificacao & {
	latitude?: string | number | null;
	longitude?: string | number | null;
	complemento?: string | null;
	numero_apartamento?: string | null;
	nome_condominio?: string | null;
};

/** Feature in the catalog. */
export type CaracteristicaCatalogo = FeatureCatalogResponse["dados"][number];

/** Property type in the catalog with its feature group. */
export type TipoImovelCatalogo = FeatureCatalogResponse["tipos"][number];

/** Feature catalog with its property-type groups. */
export type CatalogoCaracteristicas = Pick<FeatureCatalogResponse, "dados" | "tipos">;

/** Archive event as the archive views receive it. */
export type RegistroArquivo = ArchiveEventRecord;

/**
 * Item of the property or archive catalog: a property snapshot, plus the archive event
 * fields when the item comes from the archive.
 */
export type ItemCatalogo = PropertySnapshotJson & {
	registro_atual?: boolean;
	id: string;
	data_evento?: string | null;
	origem?: string | null;
};

/** One page of the property or archive catalog, as the catalog component keeps it. */
export interface ResultadoCatalogo {
	sucesso: boolean;
	dados: ItemCatalogo[];
	page: number;
	total: number;
	total_paginas: number;
	limit?: number;
	localizacao?: { com: number; sem: number };
	erros?: string[];
	mensagem?: string;
}

/** Contact file as the contact page receives it. */
export type ContatoFicha = ContactDetail;

/** Property option in the forms. */
export type ImovelOpcao = FormOptionProperty;

/** Listing checked for the OLX feed. */
export type ImovelGrupoOlx = OlxListing;

/** Result of the OLX feed check. */
export type DadosGrupoOlx = OlxFeedData;

/** Vínculo de proprietário no formulário do imóvel. */
export interface VinculoProprietario {
	id: string;
	percentual: number | null;
}

/** Dados complementares em edição no formulário do imóvel. */
export type DadosComplementaresForm = Record<string, unknown> & {
	exibir_valor_venda?: boolean;
	exibir_valor_aluguel?: boolean;
	uso?: string;
	corretores?: string[];
	captador_contato_id?: string | null;
	proximidades?: string[];
	chave_local?: string;
	observacoes_internas?: string;
};

/** Options for the contact and property link pickers. */
export interface OpcoesVinculos {
	contatos?: ContatoOpcao[];
	imoveis?: ImovelOpcao[];
}

/**
 * Dados da resposta de uma gravação; falha quando a API não os devolve.
 *
 * @param resposta - Parsed response body.
 *
 * @returns The `dados` of the response.
 */
export function dadosDaResposta<T>(resposta: { dados?: T } | null | undefined): T {
	if (resposta?.dados === undefined) throw new Error("A API não devolveu os dados esperados.");
	return resposta.dados;
}
