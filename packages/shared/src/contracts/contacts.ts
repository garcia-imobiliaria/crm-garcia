import * as z from "zod";
import { contactRoleSchema, personTypeSchema, linkRoleSchema } from "./enums";

const nullableText = z.string().nullable();

/** Contact row as sent by the contact endpoints. */
export const contactRecord = z.object({
	id: z.uuid(),
	nome: z.string(),
	tipo_pessoa: personTypeSchema,
	telefone: nullableText,
	email: nullableText,
	cpf: nullableText,
	cnpj: nullableText,
	rg: nullableText,
	conjuge_nome: nullableText,
	papeis: z.array(contactRoleSchema),
	criado_por: z.uuid().nullable(),
	criado_em: z.string(),
	atualizado_em: z.string(),
});

/** Contact row as returned by the contact endpoints. */
export type ContactRecord = z.infer<typeof contactRecord>;

/** Body to create or edit a contact. Limits mirror `TAMANHO_MAXIMO` and the name rule in the controller. */
export const contactInput = z
	.object({
		nome: z.string().trim().min(2).max(160),
		tipo_pessoa: personTypeSchema.optional(),
		telefone: z.string().max(30).nullish(),
		email: z.string().max(150).nullish(),
		cpf: z.string().max(20).nullish(),
		cnpj: z.string().max(20).nullish(),
		rg: z.string().max(30).nullish(),
		conjuge_nome: z.string().max(160).nullish(),
		papeis: z.array(contactRoleSchema).optional(),
	})
	.strict();

/** Validated body to create or edit a contact. */
export type ContactInput = z.infer<typeof contactInput>;

/** Body of a contact note (`POST /api/contatos/:id/historico`). */
export const contactNoteInput = z.object({ texto: z.string().trim().min(1).max(2000) });

/** Body that links or unlinks a contact to a property (`POST /api/contatos/:id/vinculos`). */
export const contactLinkInput = z.object({
	imovel_id: z.uuid(),
	papel: linkRoleSchema,
	remover: z.boolean().optional(),
});

/** Validated body that links or unlinks a contact to a property. */
export type ContactLinkInput = z.infer<typeof contactLinkInput>;
