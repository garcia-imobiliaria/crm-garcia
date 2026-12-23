// Contas do painel, aceites dos termos e recuperação de senha.
import { sql } from "drizzle-orm";
import {
	boolean,
	char,
	check,
	foreignKey,
	index,
	integer,
	pgTable,
	primaryKey,
	text,
	timestamp,
	unique,
	uniqueIndex,
	uuid,
	varchar,
} from "drizzle-orm/pg-core";

import type { Perfil } from "@crm/shared";

export const usuarios = pgTable(
	"usuarios",
	{
		id: uuid().defaultRandom().primaryKey().notNull(),
		nome: varchar({ length: 150 }).notNull(),
		email: varchar({ length: 150 }).notNull(),
		// Nulo enquanto o convite está pendente: a pessoa ainda não criou a senha.
		senha_hash: text(),
		perfil: varchar({ length: 20 }).$type<Perfil>().default("corretor").notNull(),
		ativo: boolean().default(true).notNull(),
		criado_em: timestamp({ withTimezone: true, mode: "date" }).defaultNow().notNull(),
		atualizado_em: timestamp({ withTimezone: true, mode: "date" }).defaultNow().notNull(),
		versao_sessao: integer().default(0).notNull(),
	},
	(table) => [
		uniqueIndex("idx_usuarios_email_normalizado").using("btree", sql`lower(TRIM(BOTH FROM email))`),
		unique("usuarios_email_key").on(table.email),
		check(
			"usuarios_perfil_check",
			sql`perfil IN ('administrador', 'gerente', 'corretor', 'marketing', 'financeiro')`,
		),
	],
);

export const usuario_recuperacoes = pgTable(
	"usuario_recuperacoes",
	{
		id: uuid().defaultRandom().primaryKey().notNull(),
		usuario_id: uuid().notNull(),
		token_hash: char({ length: 64 }).notNull(),
		expira_em: timestamp({ withTimezone: true, mode: "date" }).notNull(),
		usado_em: timestamp({ withTimezone: true, mode: "date" }),
		criado_em: timestamp({ withTimezone: true, mode: "date" }).defaultNow().notNull(),
	},
	(table) => [
		index("idx_recuperacoes_usuario").using("btree", table.usuario_id),
		foreignKey({
			columns: [table.usuario_id],
			foreignColumns: [usuarios.id],
			name: "usuario_recuperacoes_usuario_id_fkey",
		}).onDelete("cascade"),
		unique("usuario_recuperacoes_token_hash_key").on(table.token_hash),
	],
);

export const usuario_aceites = pgTable(
	"usuario_aceites",
	{
		usuario_id: uuid().notNull(),
		versao: char({ length: 64 }).notNull(),
		termos_url: text().notNull(),
		privacidade_url: text().notNull(),
		aceito_em: timestamp({ withTimezone: true, mode: "date" }).defaultNow().notNull(),
	},
	(table) => [
		foreignKey({
			columns: [table.usuario_id],
			foreignColumns: [usuarios.id],
			name: "usuario_aceites_usuario_id_fkey",
		}).onDelete("cascade"),
		primaryKey({ columns: [table.usuario_id, table.versao], name: "usuario_aceites_pkey" }),
	],
);
