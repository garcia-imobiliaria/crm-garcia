import * as z from "zod";

import { propertyStatusSchema } from "./enums";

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

/** `POST /api/imoveis/:id/fechamento` (201): the archive event created and the property's new status. */
export const closingResponse = z.object({
	sucesso: z.literal(true),
	evento_id: z.uuid(),
	status_imovel: propertyStatusSchema,
});
