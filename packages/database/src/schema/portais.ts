import { sql } from "drizzle-orm";
import { check, integer, pgTable, timestamp, varchar } from "drizzle-orm/pg-core";

/** Última vez que cada portal leu os anúncios. Uma linha por portal. */
export const portalLeituras = pgTable(
	"portal_leituras",
	{
		portal: varchar({ length: 30 }).primaryKey().notNull(),
		lido_em: timestamp({ withTimezone: true, mode: "date" }).notNull(),

		/** Quantos anúncios foram entregues; zero quando não havia nenhum pronto. */
		anuncios: integer().notNull(),
	},
	() => [check("portal_leituras_anuncios_check", sql`anuncios >= 0`)],
);
