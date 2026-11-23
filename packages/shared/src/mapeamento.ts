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

/** Ficha visível ao usuário autenticado. */
export type FichaArea = z.infer<typeof fichaArea>;

/** Venda da área, incluindo o fechamento individual de todos os imóveis vinculados. */
export const vendaArea = z
	.object({
		modo: z.enum(["area", "imoveis"]).default("area"),
		valor: z.number().positive().max(999999999999.99).optional(),
		versao: z.number().int().positive(),
		data: z.iso.date(),
		comprador: z.uuid().optional(),
		imoveis: z
			.array(
				z.object({
					id: z.uuid(),
					comprador: z.uuid().optional(),
					valor: z.number().positive().max(999999999999.99),
					atualizado_em: z.iso.datetime({ offset: true }),
				}),
			)
			.max(500)
			.refine(
				(itens) => new Set(itens.map((item) => item.id)).size === itens.length,
				"Imóveis repetidos.",
			),
	})
	.superRefine((dados, contexto) => {
		const erro = (mensagem: string) => {
			contexto.addIssue({ code: "custom", message: mensagem });
		};
		if (dados.modo === "area" && !dados.comprador) erro("Informe o comprador da área.");
		if (
			dados.modo === "imoveis" &&
			(!dados.imoveis.length || dados.imoveis.some((item) => !item.comprador))
		)
			erro("Informe o comprador de cada imóvel.");
		if (!dados.imoveis.length && !dados.valor) erro("Informe o valor da área.");
		for (const valor of [dados.valor, ...dados.imoveis.map((item) => item.valor)])
			if (valor !== undefined && Math.abs(valor * 100 - Math.round(valor * 100)) > 0.001)
				erro("Use valores com até duas casas decimais.");
		if (
			dados.valor !== undefined &&
			dados.imoveis.length &&
			Math.round(dados.valor * 100) !==
				dados.imoveis.reduce((total, item) => total + Math.round(item.valor * 100), 0)
		)
			erro("O total deve corresponder à soma dos imóveis.");
	});
