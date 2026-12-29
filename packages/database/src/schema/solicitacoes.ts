// Pedidos de edição e de exclusão de imóveis, revisados pela gestão.
import { sql } from "drizzle-orm";
import {
	check,
	foreignKey,
	index,
	jsonb,
	pgTable,
	text,
	timestamp,
	uniqueIndex,
	uuid,
	varchar,
} from "drizzle-orm/pg-core";

import { imoveis } from "./imoveis";
import { usuarios } from "./usuarios";

export const solicitacoes_edicao = pgTable(
	"solicitacoes_edicao",
	{
		id: uuid().defaultRandom().primaryKey().notNull(),
		imovel_id: uuid(),
		titulo_imovel: text().notNull(),
		solicitado_por: uuid().notNull(),
		alteracoes: jsonb().notNull(),
		base: jsonb().notNull(),
		status: text().default("pendente").notNull(),
		criado_em: timestamp({ withTimezone: true, mode: "date" }).defaultNow().notNull(),
		revisado_por: uuid(),
		revisado_em: timestamp({ withTimezone: true, mode: "date" }),
		// Nulo nas recusas anteriores à 0.12.0, que não tinham motivo.
		motivo_recusa: text(),
		// Quando quem pediu viu a decisão na lista.
		visto_em: timestamp({ withTimezone: true, mode: "date" }),
	},
	(table) => [
		uniqueIndex("edicao_pendente_usuario")
			.using("btree", table.imovel_id, table.solicitado_por)
			.where(sql`(status = 'pendente'::text)`),
		index("edicao_status_data").using("btree", table.status, table.criado_em.desc().nullsFirst()),
		foreignKey({
			columns: [table.imovel_id],
			foreignColumns: [imoveis.id],
			name: "solicitacoes_edicao_imovel_id_fkey",
		}).onDelete("set null"),
		foreignKey({
			columns: [table.solicitado_por],
			foreignColumns: [usuarios.id],
			name: "solicitacoes_edicao_solicitado_por_fkey",
		}),
		foreignKey({
			columns: [table.revisado_por],
			foreignColumns: [usuarios.id],
			name: "solicitacoes_edicao_revisado_por_fkey",
		}),
		check(
			"solicitacoes_edicao_status_check",
			sql`status = ANY (ARRAY['pendente'::text, 'aprovada'::text, 'negada'::text])`,
		),
	],
);

export const solicitacoes_exclusao = pgTable(
	"solicitacoes_exclusao",
	{
		id: uuid().defaultRandom().primaryKey().notNull(),
		imovel_id: uuid(),
		codigo_referencia: varchar({ length: 20 }),
		titulo_imovel: varchar({ length: 200 }).notNull(),
		solicitado_por: uuid().notNull(),
		motivo: text(),
		status: varchar({ length: 20 }).default("pendente").notNull(),
		revisado_por: uuid(),
		revisado_em: timestamp({ withTimezone: true, mode: "date" }),
		// Nulo nas recusas anteriores à 0.12.0, que não tinham motivo.
		motivo_recusa: text(),
		// Quando quem pediu viu a decisão na lista.
		visto_em: timestamp({ withTimezone: true, mode: "date" }),
		criado_em: timestamp({ withTimezone: true, mode: "date" }).defaultNow().notNull(),
	},
	(table) => [
		uniqueIndex("idx_exclusao_pendente")
			.using("btree", table.imovel_id)
			.where(sql`((status)::text = 'pendente'::text)`),
		index("idx_exclusao_status").using("btree", table.status, table.criado_em),
		foreignKey({
			columns: [table.imovel_id],
			foreignColumns: [imoveis.id],
			name: "solicitacoes_exclusao_imovel_id_fkey",
		}).onDelete("set null"),
		foreignKey({
			columns: [table.solicitado_por],
			foreignColumns: [usuarios.id],
			name: "solicitacoes_exclusao_solicitado_por_fkey",
		}),
		foreignKey({
			columns: [table.revisado_por],
			foreignColumns: [usuarios.id],
			name: "solicitacoes_exclusao_revisado_por_fkey",
		}),
		check("solicitacoes_exclusao_status_check", sql`status IN ('pendente', 'aprovada', 'negada')`),
		check(
			"solicitacoes_exclusao_check",
			sql`(((status)::text = 'pendente'::text) AND (revisado_por IS NULL) AND (revisado_em IS NULL)) OR (((status)::text <> 'pendente'::text) AND (revisado_por IS NOT NULL) AND (revisado_em IS NOT NULL))`,
		),
	],
);
