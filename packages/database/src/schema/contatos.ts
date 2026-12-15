// Contatos e seus vínculos, histórico, documentos, foto, cônjuge e chaves de identidade.
import { sql } from "drizzle-orm";
import {
	bigserial,
	boolean,
	check,
	foreignKey,
	index,
	jsonb,
	pgTable,
	primaryKey,
	text,
	timestamp,
	unique,
	uniqueIndex,
	uuid,
	varchar,
} from "drizzle-orm/pg-core";

import { imoveis } from "./imoveis";
import { objetos } from "./objetos";
import { usuarios } from "./usuarios";

import type { ContactRecord } from "@crm/shared";

export const contatos = pgTable(
	"contatos",
	{
		id: uuid().defaultRandom().primaryKey().notNull(),
		imobzi_id: varchar({ length: 50 }),
		nome: varchar({ length: 200 }).notNull(),
		tipo_pessoa: varchar({ length: 20 }).default("fisica"),
		telefone: varchar({ length: 30 }),
		email: varchar({ length: 150 }),
		criado_em: timestamp({ withTimezone: true, mode: "date" }).defaultNow().notNull(),
		atualizado_em: timestamp({ withTimezone: true, mode: "date" }).defaultNow().notNull(),
		criado_por: uuid(),
		conjuge_nome: varchar({ length: 160 }),
		cpf: varchar({ length: 20 }),
		cnpj: varchar({ length: 20 }),
		rg: varchar({ length: 30 }),
		papeis: text()
			.array()
			.default(sql`'{}'`)
			.notNull(),
		sexo: text().$type<NonNullable<ContactRecord["sexo"]>>(),
		telefones: jsonb().$type<ContactRecord["telefones"]>().default([]).notNull(),
		endereco: jsonb().$type<ContactRecord["endereco"]>().default({}).notNull(),
		dados_bancarios: jsonb().$type<ContactRecord["dados_bancarios"]>().default({}).notNull(),
		privado: boolean().default(true).notNull(),
		acesso_usuarios: uuid()
			.array()
			.default(sql`'{}'`)
			.notNull(),
		bloqueados: uuid()
			.array()
			.default(sql`'{}'`)
			.notNull(),
		nacionalidade: text(),
		estado_civil: text(),
		profissao: text(),
		orgao_expedidor: text(),
	},
	(table) => [
		foreignKey({
			columns: [table.criado_por],
			foreignColumns: [usuarios.id],
			name: "contatos_criado_por_fkey",
		}).onDelete("set null"),
		unique("contatos_imobzi_id_key").on(table.imobzi_id),
		check("contatos_tipo_pessoa_check", sql`tipo_pessoa IN ('fisica', 'juridica')`),
		check(
			"contatos_sexo_check",
			sql`sexo = ANY (ARRAY['masculino'::text, 'feminino'::text, 'outro'::text, 'nao_informado'::text])`,
		),
	],
);

export const contato_historico = pgTable(
	"contato_historico",
	{
		id: bigserial({ mode: "bigint" }).primaryKey().notNull(),
		contato_id: uuid().notNull(),
		campos: text()
			.array()
			.default(sql`'{}'`)
			.notNull(),
		texto: varchar({ length: 2000 }),
		criado_por: uuid(),
		criado_em: timestamp({ withTimezone: true, mode: "date" }).defaultNow().notNull(),
	},
	(table) => [
		index("contato_historico_contato_id_criado_em_idx").using(
			"btree",
			table.contato_id,
			table.criado_em.desc().nullsFirst(),
		),
		foreignKey({
			columns: [table.contato_id],
			foreignColumns: [contatos.id],
			name: "contato_historico_contato_id_fkey",
		}).onDelete("cascade"),
		foreignKey({
			columns: [table.criado_por],
			foreignColumns: [usuarios.id],
			name: "contato_historico_criado_por_fkey",
		}),
	],
);

export const contato_documentos = pgTable(
	"contato_documentos",
	{
		id: uuid().defaultRandom().primaryKey().notNull(),
		contato_id: uuid().notNull(),
		nome: varchar({ length: 160 }).notNull(),
		tipo: text().notNull(),
		mime: text().notNull(),
		objeto_id: uuid().notNull(),
		criado_por: uuid().notNull(),
		criado_em: timestamp({ withTimezone: true, mode: "date" }).defaultNow().notNull(),
		sem_vinculo_desde: timestamp({ withTimezone: true, mode: "date" }),
	},
	(table) => [
		index("contato_documentos_contato").using("btree", table.contato_id, table.criado_em),
		index("contato_documentos_retencao")
			.using("btree", table.sem_vinculo_desde)
			.where(sql`(sem_vinculo_desde IS NOT NULL)`),
		foreignKey({
			columns: [table.contato_id],
			foreignColumns: [contatos.id],
			name: "contato_documentos_contato_id_fkey",
		}).onDelete("cascade"),
		foreignKey({
			columns: [table.objeto_id],
			foreignColumns: [objetos.id],
			name: "contato_documentos_objeto_id_fkey",
		}).onDelete("restrict"),
		index("contato_documentos_objeto").using("btree", table.objeto_id),
		foreignKey({
			columns: [table.criado_por],
			foreignColumns: [usuarios.id],
			name: "contato_documentos_criado_por_fkey",
		}),
		check(
			"contato_documentos_tipo_check",
			sql`tipo = ANY (ARRAY['identidade'::text, 'residencia'::text, 'renda'::text, 'outros'::text])`,
		),
		check(
			"contato_documentos_mime_check",
			sql`mime = ANY (ARRAY['application/pdf'::text, 'image/jpeg'::text, 'image/png'::text, 'image/webp'::text])`,
		),
	],
);

export const contato_relacoes = pgTable(
	"contato_relacoes",
	{
		id: uuid().defaultRandom().primaryKey().notNull(),
		origem: uuid().notNull(),
		destino: uuid().notNull(),
		tipo: text().notNull(),
	},
	(table) => [
		uniqueIndex("contato_relacoes_par").using(
			"btree",
			sql`LEAST(origem, destino)`,
			sql`GREATEST(origem, destino)`,
			sql`tipo`,
		),
		foreignKey({
			columns: [table.origem],
			foreignColumns: [contatos.id],
			name: "contato_relacoes_origem_fkey",
		}).onDelete("cascade"),
		foreignKey({
			columns: [table.destino],
			foreignColumns: [contatos.id],
			name: "contato_relacoes_destino_fkey",
		}).onDelete("cascade"),
		check("contato_relacoes_check", sql`origem <> destino`),
	],
);

export const contato_fotos = pgTable(
	"contato_fotos",
	{
		contato_id: uuid().primaryKey().notNull(),
		mime: text().notNull(),
		objeto_id: uuid().notNull(),
		atualizado_em: timestamp({ withTimezone: true, mode: "date" }).defaultNow().notNull(),
	},
	(table) => [
		foreignKey({
			columns: [table.contato_id],
			foreignColumns: [contatos.id],
			name: "contato_fotos_contato_id_fkey",
		}).onDelete("cascade"),
		foreignKey({
			columns: [table.objeto_id],
			foreignColumns: [objetos.id],
			name: "contato_fotos_objeto_id_fkey",
		}).onDelete("restrict"),
		index("contato_fotos_objeto").using("btree", table.objeto_id),
		check(
			"contato_fotos_mime_check",
			sql`mime = ANY (ARRAY['image/jpeg'::text, 'image/png'::text, 'image/webp'::text])`,
		),
	],
);

export const contato_conjuges = pgTable(
	"contato_conjuges",
	{
		contato_id: uuid().primaryKey().notNull(),
		parceiro_id: uuid().notNull(),
		relacao_id: uuid().notNull(),
	},
	(table) => [
		foreignKey({
			columns: [table.contato_id],
			foreignColumns: [contatos.id],
			name: "contato_conjuges_contato_id_fkey",
		}).onDelete("cascade"),
		foreignKey({
			columns: [table.parceiro_id],
			foreignColumns: [contatos.id],
			name: "contato_conjuges_parceiro_id_fkey",
		}).onDelete("cascade"),
		foreignKey({
			columns: [table.relacao_id],
			foreignColumns: [contato_relacoes.id],
			name: "contato_conjuges_relacao_id_fkey",
		}).onDelete("cascade"),
		check("contato_conjuges_check", sql`contato_id <> parceiro_id`),
	],
);

export const contato_chaves = pgTable(
	"contato_chaves",
	{
		tipo: text().notNull(),
		valor: text().notNull(),
		contato_id: uuid().notNull(),
	},
	(table) => [
		foreignKey({
			columns: [table.contato_id],
			foreignColumns: [contatos.id],
			name: "contato_chaves_contato_id_fkey",
		}).onDelete("cascade"),
		primaryKey({ columns: [table.tipo, table.valor], name: "contato_chaves_pkey" }),
	],
);

export const contato_imoveis = pgTable(
	"contato_imoveis",
	{
		contato_id: uuid().notNull(),
		imovel_id: uuid().notNull(),
		papel: text().notNull(),
	},
	(table) => [
		foreignKey({
			columns: [table.contato_id],
			foreignColumns: [contatos.id],
			name: "contato_imoveis_contato_id_fkey",
		}).onDelete("cascade"),
		foreignKey({
			columns: [table.imovel_id],
			foreignColumns: [imoveis.id],
			name: "contato_imoveis_imovel_id_fkey",
		}).onDelete("cascade"),
		primaryKey({
			columns: [table.contato_id, table.imovel_id, table.papel],
			name: "contato_imoveis_pkey",
		}),
		check(
			"contato_imoveis_papel_check",
			sql`papel = ANY (ARRAY['inquilino'::text, 'fiador'::text, 'interessado'::text, 'comprador'::text])`,
		),
	],
);
