import {
	boolean,
	integer,
	jsonb,
	pgTable,
	primaryKey,
	text,
	timestamp,
	uuid,
} from "drizzle-orm/pg-core";

import { imoveis } from "./imoveis";
import { usuarios } from "./usuarios";

export const areasMapeadas = pgTable("areas_mapeadas", {
	id: uuid().primaryKey(),
	criador_id: uuid()
		.notNull()
		.references(() => usuarios.id),
	compartilhada: boolean().notNull().default(false),
	versao: integer().notNull().default(1),
	ficha: jsonb().notNull().default({}),
	nome: text().notNull(),
	pontos: jsonb().notNull(),
	cor: text().notNull(),
	opacidade: integer().notNull(),
	pasta: text().notNull(),
});
export const areasImoveis = pgTable(
	"areas_imoveis",
	{
		area_id: uuid()
			.notNull()
			.references(() => areasMapeadas.id),
		imovel_id: uuid()
			.notNull()
			.references(() => imoveis.id, { onDelete: "cascade" }),
	},
	(tabela) => [primaryKey({ columns: [tabela.area_id, tabela.imovel_id] })],
);
export const revisoesMapeamento = pgTable(
	"revisoes_mapeamento",
	{
		area_id: uuid()
			.notNull()
			.references(() => areasMapeadas.id),
		versao: integer().notNull(),
		dados: jsonb().notNull(),
		autor_id: uuid()
			.notNull()
			.references(() => usuarios.id),
		data: timestamp({ withTimezone: true }).defaultNow().notNull(),
	},
	(tabela) => [primaryKey({ columns: [tabela.area_id, tabela.versao] })],
);

export const pinsMapa = pgTable("pins_mapa", {
	id: uuid().primaryKey().defaultRandom(),
	criador_id: uuid()
		.notNull()
		.references(() => usuarios.id),
	nome: text().notNull(),
	ponto: jsonb().notNull(),
	centro: boolean().notNull().default(false),
});

export const consumoStreetView = pgTable("consumo_street_view", {
	mes: text().primaryKey(),
	eventos: integer().notNull(),
});
