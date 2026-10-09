import * as z from "zod";

/** Body of `POST /api/geocodificacao`. The address must include city and state. */
export const geocodingInput = z.object({ endereco: z.string().trim().min(10).max(600) });

/** Successful geocoding response (`dados`). `aproximado` is true when the match is not a rooftop. */
export const geocodingResult = z.object({
	sucesso: z.literal(true),
	dados: z.object({
		ponto: z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) }),
		aproximado: z.boolean(),
	}),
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
