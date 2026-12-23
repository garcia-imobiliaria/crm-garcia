import { faker } from "../faker";

import { uniqueEmail } from "./contact";

import type { CreateUserInput, Perfil } from "@crm/shared";

/** An invitation body plus the password the person will create. */
export type TestUser = CreateUserInput & { senha: string };

/**
 * A user to invite and the strong random password they will create (`contaAceita`).
 *
 * @param role - Role of the account.
 * @param overrides - Fields that replace the generated ones.
 *
 * @returns A user payload that passes the shared `createUserInput` contract.
 */
export function buildUser(role: Perfil, overrides: Partial<TestUser> = {}): TestUser {
	const name = faker.person.fullName();
	return {
		nome: name,
		email: uniqueEmail(name),
		senha: `Senha-${faker.string.alphanumeric(10)}-1`,
		perfil: role,
		...overrides,
	};
}
