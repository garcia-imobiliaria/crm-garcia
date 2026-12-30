// Ficha cadastral enviada pelo cliente por um link de ficha: o link (hash e cifra do token), o envio
// (rascunho até ser enviado, depois pendente, aprovado ou rejeitado) e os documentos anexados,
// que ficam no armazenamento de objetos.
import { sql } from "drizzle-orm";
import {
	check,
	index,
	jsonb,
	pgTable,
	text,
	timestamp,
	uniqueIndex,
	uuid,
	varchar,
} from "drizzle-orm/pg-core";

import { contatos } from "./contatos";
import { objetos } from "./objetos";
import { usuarios } from "./usuarios";

import type { AnyPgColumn } from "drizzle-orm/pg-core";

import type { RegistrationDraftData } from "@crm/shared";

export const cadastro_links = pgTable(
	"cadastro_links",
	{
		id: uuid().defaultRandom().primaryKey().notNull(),
		token_hash: varchar({ length: 64 }).notNull().unique(),
		// Token cifrado, para copiar o endereço de novo; nulo nos links anteriores à migração 0018.
		token_cifrado: text(),
		papel: text().notNull(),
		modalidade: text(),
		// Contato que a ficha completa; sem ele, a aprovação cria um contato.
		contato_id: uuid().references(() => contatos.id, { onDelete: "set null" }),
		locatario_contato_id: uuid().references(() => contatos.id, { onDelete: "set null" }),
		locatario_envio_id: uuid().references((): AnyPgColumn => cadastro_envios.id, {
			onDelete: "set null",
		}),
		criado_por: uuid()
			.notNull()
			.references(() => usuarios.id),
		expira_em: timestamp({ withTimezone: true, mode: "date" }).notNull(),
		revogado_em: timestamp({ withTimezone: true, mode: "date" }),
		criado_em: timestamp({ withTimezone: true, mode: "date" }).defaultNow().notNull(),
	},
	(table) => [
		index("cadastro_links_criado_por").on(table.criado_por, table.criado_em),
		index("cadastro_links_contato").on(table.contato_id),
		index("cadastro_links_locatario_contato").on(table.locatario_contato_id),
		index("cadastro_links_locatario_envio").on(table.locatario_envio_id),
		check("cadastro_links_papel_check", sql`papel IN ('locatario', 'fiador')`),
		check(
			"cadastro_links_modalidade_check",
			sql`modalidade IS NULL OR modalidade IN ('fiador', 'fianca_aluguel', 'caucao')`,
		),
		check("cadastro_links_contato_check", sql`contato_id IS NULL OR papel = 'locatario'`),
		check(
			"cadastro_links_locatario_check",
			sql`(papel = 'locatario' AND modalidade IS NOT NULL AND locatario_contato_id IS NULL AND locatario_envio_id IS NULL) OR papel = 'fiador'`,
		),
	],
);

export const cadastro_envios = pgTable(
	"cadastro_envios",
	{
		id: uuid().defaultRandom().primaryKey().notNull(),
		link_id: uuid()
			.notNull()
			.references(() => cadastro_links.id, { onDelete: "cascade" }),
		dados: jsonb().$type<RegistrationDraftData>().default({}).notNull(),
		status: text().default("rascunho").notNull(),
		enviado_em: timestamp({ withTimezone: true, mode: "date" }),
		// Versão do termo aceita no envio (a data é `enviado_em`); nula nos anteriores ao termo.
		termo_versao: text(),
		contato_id: uuid().references(() => contatos.id, { onDelete: "set null" }),
		revisado_por: uuid().references(() => usuarios.id),
		revisado_em: timestamp({ withTimezone: true, mode: "date" }),
		em_aprovacao_desde: timestamp({ withTimezone: true, mode: "date" }),
		criado_em: timestamp({ withTimezone: true, mode: "date" }).defaultNow().notNull(),
	},
	(table) => [
		uniqueIndex("cadastro_envios_link").on(table.link_id),
		index("cadastro_envios_status_data").on(table.status, table.enviado_em),
		check(
			"cadastro_envios_status_check",
			sql`status IN ('rascunho', 'pendente', 'aprovado', 'rejeitado')`,
		),
	],
);

export const cadastro_documentos = pgTable(
	"cadastro_documentos",
	{
		id: uuid().defaultRandom().primaryKey().notNull(),
		envio_id: uuid()
			.notNull()
			.references(() => cadastro_envios.id, { onDelete: "cascade" }),
		pessoa: text().notNull(),
		tipo: text().notNull(),
		nome: varchar({ length: 160 }).notNull(),
		mime: text().notNull(),
		objeto_id: uuid()
			.notNull()
			.references(() => objetos.id, { onDelete: "restrict" }),
		criado_em: timestamp({ withTimezone: true, mode: "date" }).defaultNow().notNull(),
	},
	(table) => [
		uniqueIndex("cadastro_documentos_pessoa_tipo").on(table.envio_id, table.pessoa, table.tipo),
		index("cadastro_documentos_objeto").on(table.objeto_id),
		check("cadastro_documentos_pessoa_check", sql`pessoa IN ('principal', 'conjuge')`),
		check(
			"cadastro_documentos_tipo_check",
			sql`tipo IN ('identidade', 'residencia', 'renda_ir', 'certidao_casamento')`,
		),
		check(
			"cadastro_documentos_mime_check",
			sql`mime IN ('application/pdf', 'image/jpeg', 'image/png', 'image/webp')`,
		),
	],
);
