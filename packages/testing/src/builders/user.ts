import { faker } from "../faker";

import { uniqueEmail } from "./contact";

import type { CreateUserInput, Perfil } from "@crm/shared";

/**
 * A user body for creation with a strong random password.
 *
 * @param role - Role of the account.
 * @param overrides - Fields that replace the generated ones.
 *
 * @returns A user payload that passes the shared `createUserInput` contract.
 */
export function buildUser(role: Perfil, overrides: Partial<CreateUserInput> = {}): CreateUserInput {
	const name = faker.person.fullName();
	return {
		nome: name,
		email: uniqueEmail(name),
		senha: `Senha-${faker.string.alphanumeric(10)}-1`,
		perfil: role,
		...overrides,
	};
}
