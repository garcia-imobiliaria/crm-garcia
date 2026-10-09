import * as z from "zod";

/** Owner entry inside `details.owners`. `share_percent` is a number from 0 to 100 with at most two decimals. */
const ownerEntry = z.object({
	id: z.uuid(),
	percentual: z.number().positive().max(100),
});

/**
 * Open-ended complementary data stored in `imoveis.dados_complementares`.
 * T18 turns this into the strict schema; until then every key is known and unknown keys are rejected.
 */
export const propertyDetailsSchema = z
	.object({
		uso: z
			.enum(["residencial", "comercial", "residencial_comercial", "rural"])
			.nullable()
			.optional(),
		proprietarios: z.array(ownerEntry).optional(),
		corretores: z.array(z.uuid()).optional(),
		captador_contato_id: z.uuid().nullable().optional(),
		proprietario_id: z.uuid().nullable().optional(),
		captador_id: z.uuid().nullable().optional(),
		corretor_id: z.uuid().nullable().optional(),
		salas: z.number().int().nonnegative().nullable().optional(),
		cozinhas: z.number().int().nonnegative().nullable().optional(),
		varandas: z.number().int().nonnegative().nullable().optional(),
		areas_servico: z.number().int().nonnegative().nullable().optional(),
		dependencias: z.number().int().nonnegative().nullable().optional(),
		area_construida: z.number().nonnegative().nullable().optional(),
		area_terreno: z.number().nonnegative().nullable().optional(),
		proximidades: z.array(z.string()).optional(),
		orientacao_solar: z
			.enum(["norte", "sul", "leste", "oeste", "nordeste", "noroeste", "sudeste", "sudoeste"])
			.nullable()
			.optional(),
		etapa: z.enum(["projeto", "construcao", "pronto"]).nullable().optional(),
		alto_padrao: z.boolean().optional(),
		aceita_permuta: z.boolean().optional(),
		esquina: z.boolean().optional(),
		visita_acompanhada: z.boolean().optional(),
		exibir_valor_venda: z.boolean().optional(),
		exibir_valor_aluguel: z.boolean().optional(),
		contrato_exclusividade: z.boolean().optional(),
		permite_placa: z.boolean().optional(),
		dimensoes_terreno: z.string().max(100).nullable().optional(),
		conjuge_nome: z.string().max(160).nullable().optional(),
		horarios_visita: z.string().max(1000).nullable().optional(),
		chave_local: z
			.enum(["caseiro", "portaria", "vizinho", "imobiliaria", "proprietario", "outros"])
			.nullable()
			.optional(),
		chave_nome: z.string().max(160).nullable().optional(),
		chave_telefone: z.string().max(30).nullable().optional(),
		observacoes_internas: z.string().max(10000).nullable().optional(),
		taxas_extras: z.number().nonnegative().nullable().optional(),
	})
	.strict();

/** Strict shape of the complementary data stored in `imoveis.dados_complementares`. */

/** Validated complementary data for writes (strict: unknown keys are rejected). */
export type PropertyDetailsInput = z.infer<typeof propertyDetailsSchema>;

/**
 * Read-side shape of `dados_complementares`. Stored rows and archive snapshots can
 * carry legacy keys that the strict write schema rejects; reads must still succeed.
 * Remove this once T18 migrates the legacy keys.
 */
export const propertyDetailsRead = propertyDetailsSchema.loose();

/** Type of the complementary data as read from storage (lenient about legacy keys). */
export type PropertyDetails = z.infer<typeof propertyDetailsRead>;
