// Contratos de locação e venda, versões, arquivos anexos e a configuração padrão.
import { sql } from "drizzle-orm";
import {
	check,
	foreignKey,
	index,
	integer,
	jsonb,
	pgTable,
	primaryKey,
	text,
	timestamp,
	uniqueIndex,
	uuid,
} from "drizzle-orm/pg-core";

import { imoveis } from "./imoveis";
import { objetos } from "./objetos";
import { usuarios } from "./usuarios";

import type {
	AgreementData,
	AgreementDocumentCategory,
	AgreementSettingsData,
	OwnedPropertyData,
} from "@crm/shared";

export const contratos = pgTable(
	"contratos",
	{
		id: uuid().defaultRandom().primaryKey().notNull(),
		criado_por: uuid().notNull(),
		imovel_id: uuid().notNull(),
		titulo: text().notNull(),
		dados: jsonb().$type<AgreementData>().notNull(),
		versao: integer().default(1).notNull(),
		criado_em: timestamp({ withTimezone: true, mode: "date" }).defaultNow().notNull(),
		atualizado_em: timestamp({ withTimezone: true, mode: "date" }).defaultNow().notNull(),
		excluido_em: timestamp({ withTimezone: true, mode: "date" }),
		excluido_por: uuid(),
	},
	(table) => [
		index("contratos_criador").using("btree", table.criado_por),
		uniqueIndex("contratos_imovel_ativo")
			.using("btree", table.imovel_id)
			.where(sql`(excluido_em IS NULL)`),
		foreignKey({
			columns: [table.criado_por],
			foreignColumns: [usuarios.id],
			name: "contratos_criado_por_fkey",
		}),
		foreignKey({
			columns: [table.imovel_id],
			foreignColumns: [imoveis.id],
			name: "contratos_imovel_id_fkey",
		}),
		foreignKey({
			columns: [table.excluido_por],
			foreignColumns: [usuarios.id],
			name: "contratos_excluido_por_fkey",
		}),
	],
);

export const contrato_versoes = pgTable(
	"contrato_versoes",
	{
		contrato_id: uuid().notNull(),
		versao: integer().notNull(),
		dados: jsonb().$type<AgreementData>().notNull(),
		criado_por: uuid().notNull(),
		criado_em: timestamp({ withTimezone: true, mode: "date" }).defaultNow().notNull(),
	},
	(table) => [
		foreignKey({
			columns: [table.contrato_id],
			foreignColumns: [contratos.id],
			name: "contrato_versoes_contrato_id_fkey",
		}),
		foreignKey({
			columns: [table.criado_por],
			foreignColumns: [usuarios.id],
			name: "contrato_versoes_criado_por_fkey",
		}),
		primaryKey({ columns: [table.contrato_id, table.versao], name: "contrato_versoes_pkey" }),
	],
);

export const contrato_documentos = pgTable(
	"contrato_documentos",
	{
		id: uuid().defaultRandom().primaryKey().notNull(),
		contrato_id: uuid().notNull(),
		versao: integer().notNull(),
		nome: text().notNull(),
		mime: text().notNull(),
		objeto_id: uuid().notNull(),
		criado_por: uuid().notNull(),
		criado_em: timestamp({ withTimezone: true, mode: "date" }).defaultNow().notNull(),
		// Cada categoria guarda o histórico de anexos dela; os antigos são do contrato.
		categoria: text().$type<AgreementDocumentCategory>().default("contrato").notNull(),
	},
	(table) => [
		index("contrato_documentos_contrato").using("btree", table.contrato_id),
		index("contrato_documentos_categoria").using(
			"btree",
			table.contrato_id,
			table.categoria,
			table.criado_em.desc(),
			table.id.desc(),
		),
		check(
			"contrato_documentos_categoria_check",
			sql`categoria IN ('contrato', 'administracao', 'vistoria_entrada', 'vistoria_saida')`,
		),
		foreignKey({
			columns: [table.contrato_id],
			foreignColumns: [contratos.id],
			name: "contrato_documentos_contrato_id_fkey",
		}),
		foreignKey({
			columns: [table.objeto_id],
			foreignColumns: [objetos.id],
			name: "contrato_documentos_objeto_id_fkey",
		}).onDelete("restrict"),
		index("contrato_documentos_objeto").using("btree", table.objeto_id),
		foreignKey({
			columns: [table.criado_por],
			foreignColumns: [usuarios.id],
			name: "contrato_documentos_criado_por_fkey",
		}),
		check(
			"contrato_documentos_mime_check",
			sql`mime = ANY (ARRAY['application/pdf'::text, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'::text])`,
		),
	],
);

export const contrato_configuracao = pgTable(
	"contrato_configuracao",
	{
		id: integer().primaryKey().notNull(),
		dados: jsonb().$type<AgreementSettingsData>().notNull(),
		versao: integer().default(1).notNull(),
		atualizado_por: uuid(),
		atualizado_em: timestamp({ withTimezone: true, mode: "date" }).defaultNow().notNull(),
	},
	(table) => [
		foreignKey({
			columns: [table.atualizado_por],
			foreignColumns: [usuarios.id],
			name: "contrato_configuracao_atualizado_por_fkey",
		}),
		check("contrato_configuracao_id_check", sql`id = 1`),
	],
);

// Imóveis da própria imobiliária: regras por proprietário (linha única, versionada).
export const imoveis_proprios_config = pgTable(
	"imoveis_proprios_config",
	{
		id: integer().primaryKey().notNull(),
		versao: integer().default(1).notNull(),
		regras: jsonb().$type<OwnedPropertyData["regras"]>().default([]).notNull(),
		atualizado_por: uuid(),
		atualizado_em: timestamp({ withTimezone: true, mode: "date" }).defaultNow().notNull(),
	},
	(table) => [
		foreignKey({
			columns: [table.atualizado_por],
			foreignColumns: [usuarios.id],
			name: "imoveis_proprios_config_atualizado_por_fkey",
		}),
		check("imoveis_proprios_config_id_check", sql`id = 1`),
	],
);
