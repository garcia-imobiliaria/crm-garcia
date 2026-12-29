import { createUserResponse } from "@crm/shared";

import { faker } from "./faker";
import { latestMessageTo } from "./mailpit";
import { checked } from "./stack-client";

import type { TestUser } from "./builders/user";
import type { CapturedMessage } from "./mailpit";
import type { Session, StackClient } from "./stack-client";

/**
 * Token of the link in an invitation or password e-mail.
 *
 * @param email - Captured message.
 *
 * @returns The token.
 */
export function tokenDoEmail(email: CapturedMessage): string {
	const token = /#token=([A-Za-z0-9_-]+)/.exec(`${email.Text}\n${email.HTML}`)?.[1];
	if (token === undefined) throw new Error("O e-mail não tem link com token.");
	return token;
}

/**
 * Address of a client no other test uses, because the limiters count requests by IP.
 *
 * @returns An address of the range reserved for benchmarks.
 */
export function enderecoDeCliente(): string {
	return `198.18.${faker.internet.ipv4().split(".").slice(2).join(".")}`;
}

/**
 * Invites a user and accepts the invitation as they would, from the e-mail in Mailpit, so the
 * account can sign in with `usuario.senha`.
 *
 * @param stack - Client of the running panel.
 * @param administrador - Session that sends the invitation.
 * @param usuario - Person invited and the password they create.
 *
 * @returns The created account.
 */
export async function contaAceita(stack: StackClient, administrador: Session, usuario: TestUser) {
	const { senha, ...convite } = usuario;
	const { dados } = checked(
		await administrador.post("/api/usuarios", convite),
		201,
		createUserResponse,
	);
	const token = tokenDoEmail(await latestMessageTo(usuario.email));
	const resposta = await stack.anonymous().request("POST", "/api/redefinir-senha", {
		body: { token, senha },
		// The reset limiter counts by IP; each accepted account comes from its own.
		headers: { "X-Forwarded-For": enderecoDeCliente() },
	});
	if (resposta.status !== 200)
		throw new Error(`Convite não aceito (${String(resposta.status)}): ${resposta.text}`);
	return dados;
}
