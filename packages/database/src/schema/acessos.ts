import { date, integer, pgTable, primaryKey, uuid } from "drizzle-orm/pg-core";

import { imoveis } from "./imoveis";

const contagens = {
	visualizacoes: integer().notNull().default(0),
	contatos: integer().notNull().default(0),
};

/** Acessos de cada imóvel no site, por dia de João Pessoa. Saem com o imóvel. */
export const imovelAcessosDiarios = pgTable(
	"imovel_acessos_diarios",
	{
		imovel_id: uuid()
			.notNull()
			.references(() => imoveis.id, { onDelete: "cascade" }),
		dia: date().notNull(),
		...contagens,
	},
	(tabela) => [primaryKey({ columns: [tabela.imovel_id, tabela.dia] })],
);

/** Acessos do site inteiro, por dia de João Pessoa. Ficam quando um imóvel é excluído. */
export const siteAcessosDiarios = pgTable("site_acessos_diarios", {
	dia: date().primaryKey(),
	...contagens,
});
