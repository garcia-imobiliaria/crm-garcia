import * as z from "zod";

/**
 * Complementary data stored in `imoveis.dados_complementares`. Every key is known and unknown
 * keys are rejected. Lot area, construction stage and owners are not here: they live in the
 * `area_terreno` and `situacao` columns and in `imovel_proprietarios`, and the database rejects
 * the old keys.
 */
export const inspectionFurnitureSchema = z
	.record(
		z
			.string()
			.regex(/^(?:[a-z_]+:[1-9][0-9]?|extra:[a-zA-Z0-9_-]+)$/)
			.max(120),
		z.array(z.string().min(1).max(160)).max(150),
	)
	.refine((distribuicao) => Object.keys(distribuicao).length <= 120, "Máximo de 120 ambientes.");

export const propertyDetailsSchema = z
	.object({
		vistoria_mobilia: inspectionFurnitureSchema.optional(),
		uso: z
			.enum(["residencial", "comercial", "residencial_comercial", "rural"])
			.nullable()
			.optional(),
		corretores: z.array(z.uuid()).optional(),
		captador_contato_id: z.uuid().nullable().optional(),
		captador_id: z.uuid().nullable().optional(),
		corretor_id: z.uuid().nullable().optional(),
		lavabos: z.number().int().min(0).max(50).nullable().optional(),
		quintais: z.number().int().min(0).max(50).nullable().optional(),
		salas: z.number().int().nonnegative().nullable().optional(),
		cozinhas: z.number().int().nonnegative().nullable().optional(),
		varandas: z.number().int().nonnegative().nullable().optional(),
		terracos: z.number().int().nonnegative().nullable().optional(),
		areas_servico: z.number().int().nonnegative().nullable().optional(),
		dependencias: z.number().int().nonnegative().nullable().optional(),
		area_construida: z.number().nonnegative().nullable().optional(),
		proximidades: z.array(z.string()).optional(),
		orientacao_solar: z
			.enum(["norte", "sul", "leste", "oeste", "nordeste", "noroeste", "sudeste", "sudoeste"])
			.nullable()
			.optional(),
		alto_padrao: z.boolean().optional(),
		aceita_permuta: z.boolean().optional(),
		aceita_financiamento: z.boolean().optional(),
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

/** Validated complementary data (strict: unknown keys are rejected). */
export type PropertyDetails = z.infer<typeof propertyDetailsSchema>;
