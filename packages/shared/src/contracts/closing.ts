import * as z from "zod";

/** Body of a closing (`POST /api/imoveis/:id/fechamento`). Only sale and rental close a deal. */
export const closingInput = z.object({
	modalidade: z.enum(["venda", "aluguel"]),
	data_evento: z.iso.date(),
	valor: z.number().positive().max(999999999999.99),
	atualizado_em: z.iso.datetime({ offset: true }),
	comissao: z.number().nonnegative().max(999999999999.99).nullish(),
});

/** Validated body that registers a sale or rental closing. */
export type ClosingInput = z.infer<typeof closingInput>;
