import * as z from "zod";

/** Body of `POST /api/geocodificacao`. The address must include city and state. */
export const geocodingInput = z.object({ endereco: z.string().trim().min(10).max(600) });

/** Address parts read from a Google result; a part Google did not return is an empty string. */
export const addressComponents = z.object({
	logradouro: z.string(),
	numero: z.string(),
	bairro: z.string(),
	cidade: z.string(),
	estado: z.string(),
	cep: z.string(),
});

/** Type of the address parts read from a Google result. */
export type AddressComponents = z.infer<typeof addressComponents>;

/**
 * Successful geocoding response (`dados`). `aproximado` is true when the match is not a rooftop;
 * `endereco` holds the parts of the matched address.
 */
export const geocodingResult = z.object({
	sucesso: z.literal(true),
	dados: z.object({
		endereco: addressComponents,
		ponto: z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) }),
		aproximado: z.boolean(),
	}),
});

/** Session token that groups one address search for Google's billing. */
const sessaoBusca = z.string().regex(/^[a-zA-Z0-9_-]{10,80}$/);

/**
 * Body of `POST /api/enderecos/sugestoes`: `texto` asks for suggestions while typing, `placeId`
 * asks for the parts of the chosen suggestion.
 */
export const addressSuggestionInput = z.union([
	z.strictObject({ sessao: sessaoBusca, texto: z.string().trim().min(4).max(300) }),
	z.strictObject({ sessao: sessaoBusca, placeId: z.string().regex(/^[a-zA-Z0-9_-]{5,200}$/) }),
]);

/** Suggestions for a typed address (`POST /api/enderecos/sugestoes` with `texto`). */
export const addressSuggestionsResponse = z.object({
	sucesso: z.literal(true),
	dados: z.array(z.object({ id: z.string(), texto: z.string() })),
});

/** Parts of a chosen suggestion (`POST /api/enderecos/sugestoes` with `placeId`). */
export const addressDetailResponse = z.object({
	sucesso: z.literal(true),
	dados: z.object({ endereco: addressComponents }),
});

/** Coarse map region of a showcase property (never the exact coordinates). */
export const showcaseRegion = z.object({
	codigo: z.string(),
	lat: z.number(),
	lng: z.number(),
	raio: z.number(),
});

/** Photo exposed by the showcase: a URL served by the public media route. */
export const showcasePhoto = z.object({ url: z.string() });

/**
 * One property on the public showcase. Only the whitelisted fields are present; the
 * sale, rent and daily values are `null` when the owner hides them from the site.
 */
export const showcaseProperty = z.object({
	id: z.uuid(),
	codigo_referencia: z.string(),
	titulo: z.string().nullable(),
	descricao: z.string().nullable(),
	tipo_imovel: z.string(),
	finalidade: z.string(),
	bairro: z.string().nullable(),
	cidade: z.string().nullable(),
	estado: z.string().nullable(),
	area_util: z.string().nullable(),
	area_total: z.string().nullable(),
	quartos: z.number().int().nullable(),
	suites: z.number().int().nullable(),
	banheiros: z.number().int().nullable(),
	vagas_garagem: z.number().int().nullable(),
	valor_venda: z.string().nullable(),
	valor_aluguel: z.string().nullable(),
	valor_temporada: z.string().nullable(),
	valor_condominio: z.string().nullable(),
	valor_iptu: z.string().nullable(),
	regiao: showcaseRegion.nullable(),
	fotos: z.array(showcasePhoto),
	caracteristicas: z.array(z.string()),
});

/** Map region with the count and the neighbourhoods inside it. */
export const showcaseRegionGroup = showcaseRegion.extend({
	quantidade: z.number().int().nonnegative(),
	bairros: z.array(z.string()),
});

/** `GET /publico/imoveis`: a page of showcase properties with filters, regions and totals. */
export const showcaseListResponse = z.object({
	dados: z.array(showcaseProperty),
	tipos: z.array(z.string()),
	regioes: z.array(showcaseRegionGroup),
	total: z.number().int().nonnegative(),
	page: z.number().int().positive(),
	paginas: z.number().int().nonnegative(),
});

/** `GET /publico/imoveis/:id`. */
export const showcaseDetailResponse = z.object({ dados: showcaseProperty });

/**
 * `POST /publico/acessos`: one visit to a property page, or one tap on a contact button of the
 * site. It says nothing about who did it. A contact outside a property page has no `imovel_id`.
 */
export const siteEventInput = z.discriminatedUnion("evento", [
	z.strictObject({ evento: z.literal("visualizacao"), imovel_id: z.uuid() }),
	z.strictObject({ evento: z.literal("contato"), imovel_id: z.uuid().optional() }),
]);

/** Type of one counted event of the site. */
export type SiteEventInput = z.infer<typeof siteEventInput>;
