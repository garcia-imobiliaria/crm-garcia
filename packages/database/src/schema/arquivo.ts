// Arquivo: negócios fechados e históricos, com o retrato do imóvel.
import { sql } from "drizzle-orm";
import {
	boolean,
	check,
	date,
	foreignKey,
	index,
	jsonb,
	numeric,
	pgTable,
	smallint,
	text,
	timestamp,
	uniqueIndex,
	uuid,
	varchar,
} from "drizzle-orm/pg-core";

import { imoveis } from "./imoveis";
import { objetos } from "./objetos";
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
		check("arquivo_eventos_sem_fotos", sql`NOT (dados ? 'fotos')`),
	],
);

// Fotos de um evento do Arquivo, como estavam no fechamento ou no registro. Não mudam depois de
// gravadas (gatilho em `0012_fotos_em_objetos`); saem com o evento.
export const arquivo_fotos = pgTable(
	"arquivo_fotos",
	{
		id: uuid().defaultRandom().primaryKey().notNull(),
		evento_id: uuid().notNull(),
		objeto_id: uuid(),
		link: text(),
		url: text().generatedAlwaysAs(sql`COALESCE(link, '/api/fotos/' || objeto_id::text)`),
		titulo: varchar({ length: 160 }),
		ordem: smallint().notNull(),
		is_capa: boolean().default(false).notNull(),
	},
	(table) => [
		index("idx_arquivo_fotos_evento").using("btree", table.evento_id),
		index("idx_arquivo_fotos_objeto").using("btree", table.objeto_id),
		uniqueIndex("idx_arquivo_uma_capa")
			.using("btree", table.evento_id)
			.where(sql`(is_capa = true)`),
		foreignKey({
			columns: [table.evento_id],
			foreignColumns: [arquivo_eventos.id],
			name: "arquivo_fotos_evento_id_fkey",
		}).onDelete("cascade"),
		foreignKey({
			columns: [table.objeto_id],
			foreignColumns: [objetos.id],
			name: "arquivo_fotos_objeto_id_fkey",
		}).onDelete("restrict"),
		check("arquivo_fotos_origem_check", sql`(objeto_id IS NULL) <> (link IS NULL)`),
	],
);
