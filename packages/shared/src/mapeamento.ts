import * as z from "zod";

export const dadosArea = z.object({
	ficha: z
		.object({
			acessos: z.array(z.uuid()).max(500).optional(),
			proprietarios: z.array(z.uuid()).max(100).optional(),
			proprietario: z.string().max(3000).optional(),
			captador_id: z.uuid().optional(),
			captador: z.string().max(200).optional(),
			descricao: z.string().max(30000).optional(),
			valor: z.number().nonnegative().optional(),
			linha: z
				.string()
				.regex(/^#[0-9a-f]{6}$/i)
				.optional(),
		})
		.optional(),
	nome: z.string().trim().min(1).max(200),
	pasta: z.string().trim().max(200),
	cor: z.string().regex(/^#[0-9a-f]{6}$/i),
	opacidade: z.number().int().min(0).max(100),
	pontos: z
		.array(z.tuple([z.number().min(-180).max(180), z.number().min(-90).max(90)]))
		.min(3)
		.max(10000)
		.refine(
			(pontos) => new Set(pontos.map((par) => par.join(","))).size >= 3,
			"Indique três vértices distintos.",
		),
	compartilhada: z.boolean(),
});
export const gravacaoArea = dadosArea.extend({
	imoveis: z
		.array(z.uuid())
		.max(500)
		.refine((ids) => new Set(ids).size === ids.length, "Imóveis repetidos.")
		.optional(),
	id: z.uuid(),
	versao: z.number().int().nonnegative(),
});
export const fichaArea = gravacaoArea.extend({
	negociada: z.boolean().optional(),
	criador_id: z.uuid().optional(),
	editavel: z.boolean(),
});
export type FichaArea = z.infer<typeof fichaArea>;

/** Venda da área, incluindo o fechamento individual de todos os imóveis vinculados. */
export const vendaArea = z.object({
	versao: z.number().int().positive(),
	data: z.iso.date(),
	comprador: z.uuid(),
	imoveis: z
		.array(
			z.object({
				id: z.uuid(),
				valor: z.number().positive().max(999999999999.99),
				atualizado_em: z.iso.datetime({ offset: true }),
			}),
		)
		.min(1)
		.max(500)
		.refine(
			(itens) => new Set(itens.map((item) => item.id)).size === itens.length,
			"Imóveis repetidos.",
		),
});
