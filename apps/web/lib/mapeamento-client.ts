import { z } from "zod";

import { fichaArea } from "@crm/shared";

/** Area list returned to the authenticated user. */
export const listaMapeamento = z.object({ dados: fichaArea.array() });

/** Eligible people and the creator's default selection. */
export const equipeMapeamento = z.object({
	usuario: z.string(),
	nome: z.string(),
	padrao: z.array(z.string()),
	usuarios: z.array(z.object({ id: z.string(), nome: z.string(), perfil: z.string() })),
});

/** Visible property choices and their current links. */
export const imoveisMapeamento = z.object({
	dados: z.array(
		z.object({
			id: z.string(),
			nome: z.string(),
			vinculado: z.boolean(),
			sugerido: z.boolean().optional(),
			foto: z.string().nullish(),
		}),
	),
});

/** Minimal history displayed on the area file. */
export const historicoMapeamento = z.object({
	dados: z.array(
		z.object({ versao: z.number(), data: z.string(), dados: z.object({ nome: z.string() }) }),
	),
});

/** Version stored after saving an area. */
export const areaGravada = z.object({ versao: z.number().int() });

/** Street View usage this month and the alerts already reached. */
export const consumoVistaRua = z.object({
	mes: z.string(),
	eventos: z.number(),
	avisos: z.array(z.number()),
});

/** Extracts a readable message from a failed API response. */
export async function erroMapeamento(resposta: Response, padrao: string): Promise<string> {
	const resultado = z.object({ mensagem: z.string() }).safeParse(await resposta.json());
	return resultado.success ? resultado.data.mensagem : padrao;
}
