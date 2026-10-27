import * as z from "zod";

import { successEnvelope } from "./envelope";

/** An explicit owner rule overrides the default, including an empty selection. */
export const ownedPropertyRule = z.object({
	contato_id: z.uuid(),
	adicionado: z.boolean().optional(),
	todos: z.boolean(),
	imoveis: z.array(z.uuid()).max(10000),
});

/** Versioned management configuration. */
export const ownedPropertySettings = z.object({
	versao: z.number().int().positive(),
	regras: z.array(ownedPropertyRule).max(10000),
});

/** Available owners and their properties, restricted to management. */
export const ownedPropertyResponse = successEnvelope(
	ownedPropertySettings.extend({
		proprietarios: z.array(
			z.object({
				id: z.uuid(),
				nome: z.string(),
				padrao: z.boolean(),
				imoveis: z.array(
					z.object({
						id: z.uuid(),
						endereco: z.string(),
						foto: z.string().nullable(),
						inquilinos: z.array(z.string()),
					}),
				),
			}),
		),
	}),
);

/** Management response payload. */
export type OwnedPropertyData = z.infer<typeof ownedPropertyResponse>["dados"];
