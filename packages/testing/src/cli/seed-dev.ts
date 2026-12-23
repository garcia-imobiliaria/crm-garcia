// Fills a development database with the realistic baseline through the panel API.
// Usage: SEED_ADMIN_EMAIL=… SEED_ADMIN_PASSWORD=… bun run db:seed [--allow-non-empty] [--no-photos]
import { randomUUID } from "node:crypto";

import { propertyListResponse } from "@crm/shared";

import { buildUser } from "../builders/user";
import { contaAceita } from "../invitations";
import { seedBaseline, summarizeSeed } from "../seed";
import { checked, StackClient } from "../stack-client";

const baseUrl = process.env.SEED_BASE_URL ?? "http://localhost:3001";
const adminEmail = process.env.SEED_ADMIN_EMAIL;
const adminPassword = process.env.SEED_ADMIN_PASSWORD;
const allowNonEmpty = process.argv.includes("--allow-non-empty");
const photos = !process.argv.includes("--no-photos");

console.log(`Seed target: ${baseUrl}`);
if (adminEmail === undefined || adminPassword === undefined) {
	console.error("Defina SEED_ADMIN_EMAIL e SEED_ADMIN_PASSWORD (conta de administrador).");
	process.exit(1);
}

const client = new StackClient(baseUrl);
const admin = await client.login(adminEmail, adminPassword);

const existing = checked(await admin.get("/api/imoveis?limit=1"), 200, propertyListResponse);
if (existing.total > 0 && !allowNonEmpty) {
	console.error(
		`Recusado: o destino já tem ${String(existing.total)} imóvel(is). Use --allow-non-empty para semear mesmo assim.`,
	);
	process.exit(1);
}

/**
 * Session of a profile, since the seed acts as several and a new database only has the
 * administrator. Uses the account in `SEED_<PERFIL>_EMAIL` and `SEED_<PERFIL>_PASSWORD` when set
 * (staging, whose e-mails the seed cannot read); otherwise invites a throwaway account and accepts
 * the invitation from the local Mailpit.
 *
 * @param perfil - Profile needed.
 *
 * @returns The account's e-mail, password and logged-in session.
 */
async function createActor(perfil: "gerente" | "corretor") {
	const variavel = `SEED_${perfil.toUpperCase()}`;
	const email = process.env[`${variavel}_EMAIL`];
	const senha = process.env[`${variavel}_PASSWORD`];
	if (email !== undefined && senha !== undefined)
		return { email, senha: "(a informada)", session: await client.login(email, senha) };
	const input = buildUser(perfil, { senha: `Seed-${randomUUID()}` });
	await contaAceita(client, admin, input);
	return {
		email: input.email,
		senha: input.senha,
		session: await client.login(input.email, input.senha),
	};
}

const manager = await createActor("gerente");
const agent = await createActor("corretor");
const manifest = await seedBaseline(client, {
	photos,
	sessions: { administrador: admin, gerente: manager.session, corretor: agent.session },
});

console.log(summarizeSeed(manifest));
console.log("Contas usadas pelo seed (a senha não é mostrada de novo):");
console.log(`  gerente:  ${manager.email}  ${manager.senha}`);
console.log(`  corretor: ${agent.email}  ${agent.senha}`);
