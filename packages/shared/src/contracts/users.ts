import * as z from "zod";

import { perfilSchema } from "./enums";

/**
 * Body to invite a user (administrators only). The person creates their own password from the
 * e-mailed link; `perfil` defaults to `corretor` on the server.
 */
export const createUserInput = z.object({
	nome: z.string().trim().min(2).max(150),
	email: z.string().trim().max(150).pipe(z.email()),
	perfil: perfilSchema.optional(),
});

/** Validated body to invite a user; the role defaults to `corretor` on the server. */
export type CreateUserInput = z.infer<typeof createUserInput>;

/**
 * Invited user as returned by `POST /api/usuarios` (201). When `convite_enviado` is false the account
 * exists but the e-mail failed, and the invitation must be sent again.
 */
export const createdUser = z.object({
	id: z.uuid(),
	nome: z.string(),
	email: z.string(),
	perfil: perfilSchema,
	criado_em: z.string(),
	convite_enviado: z.boolean(),
});

/** A panel account as administrators see it in `GET /api/usuarios`; never carries the password. */
export const userRecord = z.object({
	id: z.uuid(),
	nome: z.string(),
	email: z.string(),
	perfil: perfilSchema,
	ativo: z.boolean(),

	/** The person was invited and has not created a password yet. */
	convite_pendente: z.boolean(),
	criado_em: z.string(),
});

/** Panel account listed or edited by an administrator. */
export type UserRecord = z.infer<typeof userRecord>;

/**
 * Body of `PUT /api/usuarios/:id` (administrators only): every editable field, so the form sends
 * what it shows. Deactivating ends the account's sessions; reactivating does not revive them.
 */
export const updateUserInput = z.object({
	nome: z.string().trim().min(2).max(150),
	perfil: perfilSchema,
	ativo: z.boolean(),
});

/** Validated body to edit a user. */
export type UpdateUserInput = z.infer<typeof updateUserInput>;
