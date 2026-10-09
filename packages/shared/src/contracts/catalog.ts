import * as z from "zod";
import { featureCategorySchema } from "./enums";

/** Feature catalog entry (`features` table). */
export const featureCatalogRecord = z.object({
	codigo: z.string(),
	nome: z.string(),
	categoria: featureCategorySchema,
	grupo: z.string().nullable(),
	grupos_tipo: z.array(z.string()),
	ordem: z.number().int(),
	ativo: z.boolean(),
});

/** Options for the property and contact forms (`GET /api/opcoes-cadastro`). */
export const formOptions = z.object({
	sucesso: z.literal(true),
	contatos: z.array(z.object({ id: z.uuid(), nome: z.string() }).loose()),
	usuarios: z.array(z.object({ id: z.uuid(), nome: z.string() })),
	imoveis: z.array(
		z.object({
			id: z.uuid(),
			titulo: z.string().nullable(),
			tipo_imovel: z.string(),
			codigo_referencia: z.string(),
		}),
	),
	cota_destaque: z.null(),
});

/** Options for the property and contact forms, as returned by the API. */
export type FormOptions = z.infer<typeof formOptions>;
