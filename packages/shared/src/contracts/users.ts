import * as z from "zod";

import { perfilSchema } from "./enums";

/**
 * Body to create a user (administrators only). Mirrors `validarCredenciais` with
 * `cadastro = true`; `perfil` defaults to `corretor` on the server.
 */
export const createUserInput = z.object({
	nome: z.string().trim().min(2).max(150),
	email: z.string().trim().max(150).pipe(z.email()),
	senha: z.string().min(8).max(72),
	perfil: perfilSchema.optional(),
});

/** Validated body to create a user; the role defaults to `corretor` on the server. */
export type CreateUserInput = z.infer<typeof createUserInput>;

/** Created user as returned by `POST /api/usuarios` (201). */
export const createdUser = z.object({
	id: z.uuid(),
	nome: z.string(),
	email: z.string(),
	perfil: perfilSchema,
	criado_em: z.string(),
});
