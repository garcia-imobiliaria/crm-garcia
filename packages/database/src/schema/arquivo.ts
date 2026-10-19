// Arquivo: negócios fechados e históricos, com o retrato do imóvel.
import { sql } from "drizzle-orm";
import {
	check,
	date,
	foreignKey,
	jsonb,
	numeric,
	pgTable,
	timestamp,
	uuid,
	varchar,
} from "drizzle-orm/pg-core";

import { imoveis } from "./imoveis";
import { usuarios } from "./usuarios";

export const arquivo_eventos = pgTable(
	"arquivo_eventos",
	{
		id: uuid().defaultRandom().primaryKey().notNull(),
		imovel_id: uuid(),
		dados: jsonb().notNull(),
		data_evento: date().notNull(),
		origem: varchar({ length: 30 }).notNull(),
		criado_por: uuid().notNull(),
		criado_em: timestamp({ withTimezone: true, mode: "date" }).defaultNow().notNull(),
		atualizado_em: timestamp({ withTimezone: true, mode: "date" }).defaultNow().notNull(),
		comissao: numeric({ precision: 14, scale: 2 }),
		reaberto_imovel_id: uuid(),
		reaberto_em: timestamp({ withTimezone: true, mode: "date" }),
	},
	(table) => [
		foreignKey({
			columns: [table.imovel_id],
			foreignColumns: [imoveis.id],
			name: "arquivo_eventos_imovel_id_fkey",
		}).onDelete("set null"),
		foreignKey({
			columns: [table.criado_por],
			foreignColumns: [usuarios.id],
			name: "arquivo_eventos_criado_por_fkey",
		}),
		foreignKey({
			columns: [table.reaberto_imovel_id],
			foreignColumns: [imoveis.id],
			name: "arquivo_eventos_reaberto_imovel_id_fkey",
		}).onDelete("set null"),
		check("arquivo_eventos_origem_check", sql`origem IN ('imobiliaria', 'concorrente', 'externo')`),
		check("arquivo_eventos_comissao_check", sql`comissao >= (0)::numeric`),
	],
);
