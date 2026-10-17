// Catálogo de características (os dados iniciais vêm da migração de dados).
import { sql } from "drizzle-orm";
import { boolean, check, pgTable, smallint, text, varchar } from "drizzle-orm/pg-core";

export const caracteristicas = pgTable(
	"caracteristicas",
	{
		codigo: varchar({ length: 80 }).primaryKey().notNull(),
		nome: varchar({ length: 120 }).notNull(),
		categoria: varchar({ length: 20 }).notNull(),
		grupo: varchar({ length: 60 }).notNull(),
		grupos_tipo: text()
			.array()
			.default(sql`'{}'`)
			.notNull(),
		ordem: smallint().default(0).notNull(),
		ativo: boolean().default(true).notNull(),
	},
	() => [
		check("caracteristicas_categoria_check", sql`categoria IN ('imovel', 'condominio', 'gerais')`),
	],
);
