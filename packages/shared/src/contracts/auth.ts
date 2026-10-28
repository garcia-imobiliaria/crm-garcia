import * as z from "zod";

import { perfilSchema } from "./enums";
import { successEnvelope } from "./envelope";

/** Login body. The password is limited to 72 bytes (bcrypt), checked by the server rules. */
export const loginInput = z.object({
	email: z.string().trim().max(150).pipe(z.email()),
	senha: z.string().min(1).max(72),
});

/** Validated body of a login request. */
export type LoginInput = z.infer<typeof loginInput>;

/** Authenticated user as returned to the panel. The session token never appears in a body. */
export const sessionUser = z.object({
	id: z.uuid(),
	nome: z.string(),
	email: z.string(),
	perfil: perfilSchema,
});

/** Authenticated user exposed to the panel; never includes credentials. */
export type SessionUser = z.infer<typeof sessionUser>;

/** Response of a successful `POST /api/login`. */
export const loginResponse = z.object({ sucesso: z.literal(true), usuario: sessionUser });

/** Public login configuration: legal links, the accepted revision and whether password reset is available. */
export const loginConfig = z.object({
	termos: z.string().nullable(),
	privacidade: z.string().nullable(),
	versao: z.string(),
	pronto: z.boolean(),
	recuperacao: z.string(),
	erro: z.string().optional(),
});

/** Public login configuration: legal links, accepted revision and availability of password reset. */
export type LoginConfig = z.infer<typeof loginConfig>;

/** `GET /api/login/config`. */
export const loginConfigResponse = successEnvelope(loginConfig);

/** Forgot-password body. */
export const forgotPasswordInput = z.object({
	email: z.string().trim().max(150).pipe(z.email()),
});

/** Success body that only carries a message: forgot password (same answer whether or not the account exists) and document removal. */
export const messageResponse = z.object({ sucesso: z.literal(true), mensagem: z.string() });

/** Reset-password body: the token from the e-mail link (64 lowercase hex characters) and the new password. */
export const resetPasswordInput = z.object({
	token: z.string().regex(/^[a-f0-9]{64}$/),
	senha: z.string().min(8).max(72),
});
