// Objetos guardados no armazenamento: um arquivo enviado, pela chave. Quem usa o arquivo aponta
// para o objeto; o objeto sem referências é apagado (D9).
import { sql } from "drizzle-orm";
import {
	bigint,
	char,
	check,
	index,
	pgTable,
	text,
	timestamp,
	uuid,
	varchar,
} from "drizzle-orm/pg-core";

export const objetos = pgTable(
	"objetos",
	{
		id: uuid().defaultRandom().primaryKey().notNull(),
		chave: text().notNull().unique("objetos_chave_key"),
		tipo: varchar({ length: 100 }).notNull(),
		tamanho: bigint({ mode: "number" }).notNull(),
		hash: char({ length: 64 }).notNull(),
		criado_em: timestamp({ withTimezone: true, mode: "date" }).defaultNow().notNull(),
	},
	(table) => [
		index("idx_objetos_criado_em").using("btree", table.criado_em),
		check("objetos_tamanho_check", sql`tamanho > 0`),
		check("objetos_hash_check", sql`hash ~ '^[0-9a-f]{64}$'`),
	],
);
