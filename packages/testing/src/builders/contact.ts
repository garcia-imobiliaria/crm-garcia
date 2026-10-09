import { CONTACT_ROLES, type ContactInput } from "@crm/shared";
import { cnpj, cpf, phone } from "../documents";
import { faker } from "../faker";

/**
 * Lowercase ASCII slug of a text, used to build e-mail addresses from names.
 *
 * @param text - Any text, possibly with accents.
 *
 * @returns Letters and digits separated by dots.
 */
export function asciiSlug(text: string): string {
	return text
		.normalize("NFD")
		.replace(/[̀-ͯ]/g, "")
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, ".")
		.replace(/^\.+|\.+$/g, "");
}

/**
 * A unique e-mail address on the reserved test domain.
 *
 * @param name - Person or company name the address is derived from.
 *
 * @returns An address like `ana.souza.k3x9@teste.example`.
 */
export function uniqueEmail(name: string): string {
	return `${asciiSlug(name).slice(0, 40)}.${faker.string.alphanumeric(4).toLowerCase()}@teste.example`;
}

/**
 * A contact body for creation: an individual (80%) with a valid CPF, or a company with a
 * valid CNPJ, with phone, e-mail and one or two roles.
 *
 * @param overrides - Fields that replace the generated ones.
 *
 * @returns A contact payload that passes the shared `contactInput` contract.
 */
export function buildContact(overrides: Partial<ContactInput> = {}): ContactInput {
	const company = faker.datatype.boolean({ probability: 0.2 });
	const name = company ? faker.company.name() : faker.person.fullName();
	return {
		nome: name,
		tipo_pessoa: company ? "juridica" : "fisica",
		telefone: phone(),
		email: uniqueEmail(name),
		...(company ? { cnpj: cnpj() } : { cpf: cpf() }),
		papeis: faker.helpers.arrayElements(CONTACT_ROLES, { min: 1, max: 2 }),
		...overrides,
	};
}
