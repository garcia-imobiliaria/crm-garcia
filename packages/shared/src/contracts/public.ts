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
