// Imóveis e o que pertence a cada um: fotos, mídias, proprietários, histórico, documentos e características.
import { sql } from "drizzle-orm";
import {
	bigserial,
	boolean,
	char,
	check,
	foreignKey,
	index,
	jsonb,
	numeric,
	pgTable,
	primaryKey,
	smallint,
	text,
	timestamp,
	unique,
	uniqueIndex,
	uuid,
	varchar,
} from "drizzle-orm/pg-core";

import { caracteristicas } from "./caracteristicas";
import { contatos } from "./contatos";
import { objetos } from "./objetos";
import { usuarios } from "./usuarios";

import type { PropertyDetails } from "@crm/shared";

export const imoveis = pgTable(
	"imoveis",
	{
		id: uuid().defaultRandom().primaryKey().notNull(),
		codigo_referencia: varchar({ length: 20 }),
		titulo: varchar({ length: 200 }),
		descricao: text(),
		tipo_imovel: varchar({ length: 50 }).notNull(),
		finalidade: varchar({ length: 30 }).notNull(),
		status: varchar({ length: 20 }).default("disponivel").notNull(),
		cep: varchar({ length: 9 }),
		logradouro: varchar({ length: 200 }),
		numero: varchar({ length: 20 }),
		complemento: varchar({ length: 100 }),
		bairro: varchar({ length: 100 }),
		cidade: varchar({ length: 100 }),
		estado: char({ length: 2 }),
		latitude: numeric({ precision: 10, scale: 7 }),
		longitude: numeric({ precision: 10, scale: 7 }),
		valor_venda: numeric({ precision: 14, scale: 2 }),
		valor_aluguel: numeric({ precision: 14, scale: 2 }),
		valor_condominio: numeric({ precision: 14, scale: 2 }),
		valor_iptu: numeric({ precision: 14, scale: 2 }),
		area_util: numeric({ precision: 10, scale: 2 }),
		area_total: numeric({ precision: 10, scale: 2 }),
		quartos: smallint().default(0),
		suites: smallint().default(0),
		banheiros: smallint().default(0),
		vagas_garagem: smallint().default(0),
		mobiliado: boolean().default(false),
		aceita_pet: boolean().default(false),
		ano_construcao: smallint(),
		publicado_site: boolean().default(false),
		destaque: boolean().default(false),
		slug: varchar({ length: 220 }),
		criado_por: uuid(),
		criado_em: timestamp({ withTimezone: true, mode: "date" }).defaultNow().notNull(),
		atualizado_em: timestamp({ withTimezone: true, mode: "date" }).defaultNow().notNull(),
		imobzi_id: varchar({ length: 50 }),
		ativo: boolean().default(true),
		situacao: varchar({ length: 30 }),
		exclusividade: boolean().default(false),
		tem_placa: boolean().default(false),
		privado: boolean().default(false),
		codigo_alternativo: varchar({ length: 50 }),
		quadra_bloco: varchar({ length: 50 }),
		area_terreno: numeric({ precision: 10, scale: 2 }),
		andares: smallint(),
		elevadores: smallint(),
		nome_condominio: varchar({ length: 150 }),
		medida_frente: numeric({ precision: 10, scale: 2 }),
		medida_fundo: numeric({ precision: 10, scale: 2 }),
		medida_direita: numeric({ precision: 10, scale: 2 }),
		medida_esquerda: numeric({ precision: 10, scale: 2 }),
		medida_raio: numeric({ precision: 10, scale: 2 }),
		unidade_medida_terreno: varchar({ length: 20 }),
		parcelas_iptu: smallint(),
		titulo_site: varchar({ length: 200 }),
		meta_descricao_site: varchar({ length: 300 }),
		mostrar_valor_site: boolean().default(true),
		link_anuncio_externo: text(),
		em_condominio: boolean(),
		valor_temporada: numeric({ precision: 14, scale: 2 }),
		visivel_corretores: boolean().default(false).notNull(),
		numero_apartamento: varchar({ length: 20 }),
		andar: smallint(),
		exclusividade_captacao: boolean().default(false).notNull(),
		exclusividade_venda: boolean().default(false).notNull(),
		publicar_portais: boolean().default(false).notNull(),
		dados_complementares: jsonb().$type<PropertyDetails>().default({}).notNull(),
	},
	(table) => [
		index("idx_imoveis_cidade_bairro").using("btree", table.cidade, table.bairro),
		index("idx_imoveis_finalidade").using("btree", table.finalidade),
		index("idx_imoveis_imobzi_id").using("btree", table.imobzi_id),
		index("idx_imoveis_publicado_site")
			.using("btree", table.publicado_site)
			.where(sql`(publicado_site = true)`),
		index("idx_imoveis_status").using("btree", table.status),
		index("idx_imoveis_tipo").using("btree", table.tipo_imovel),
		index("idx_imoveis_valores").using("btree", table.valor_venda, table.valor_aluguel),
		unique("imoveis_codigo_referencia_key").on(table.codigo_referencia),
		unique("imoveis_slug_key").on(table.slug),
		unique("imoveis_imobzi_id_key").on(table.imobzi_id),
		check(
			"imoveis_status_check",
			sql`status IN ('disponivel', 'reservado', 'alugado', 'vendido', 'inativo')`,
		),
		check(
			"imoveis_finalidade_check",
			sql`finalidade IN ('venda', 'aluguel', 'venda_aluguel', 'temporada', 'venda_temporada', 'aluguel_temporada', 'venda_aluguel_temporada')`,
		),
		check(
			"imoveis_valor_temporada_check",
			sql`(valor_temporada IS NULL) OR ((valor_temporada >= (0)::numeric) AND (valor_temporada <> 'NaN'::numeric))`,
		),
		check("imoveis_andar_check", sql`andar >= 0`),
		check(
			"imoveis_dados_complementares_check",
			sql`jsonb_typeof(dados_complementares) = 'object'::text`,
		),
		check(
			"imoveis_dados_complementares_sem_duplicados",
			sql`NOT (dados_complementares ?| ARRAY['area_terreno'::text, 'etapa'::text, 'proprietarios'::text, 'proprietario_id'::text])`,
		),
		check("imoveis_situacao_check", sql`situacao IN ('lancamento', 'em_construcao', 'pronto')`),
	],
);

export const imovel_fotos = pgTable(
	"imovel_fotos",
	{
		id: uuid().defaultRandom().primaryKey().notNull(),
		imovel_id: uuid().notNull(),
		link: text(),
		objeto_id: uuid(),
		url: text().generatedAlwaysAs(sql`COALESCE(link, '/api/fotos/' || objeto_id::text)`),
		ordem: smallint().default(0).notNull(),
		is_capa: boolean().default(false).notNull(),
		criado_em: timestamp({ withTimezone: true, mode: "date" }).defaultNow().notNull(),
		titulo: varchar({ length: 160 }),
	},
	(table) => [
		index("idx_imovel_fotos_objeto").using("btree", table.objeto_id),
		foreignKey({
			columns: [table.objeto_id],
			foreignColumns: [objetos.id],
			name: "imovel_fotos_objeto_id_fkey",
		}).onDelete("restrict"),
		check("imovel_fotos_origem_check", sql`(objeto_id IS NULL) <> (link IS NULL)`),
		uniqueIndex("idx_imovel_uma_capa")
			.using("btree", table.imovel_id)
			.where(sql`(is_capa = true)`),
		foreignKey({
			columns: [table.imovel_id],
			foreignColumns: [imoveis.id],
			name: "imovel_fotos_imovel_id_fkey",
		}).onDelete("cascade"),
	],
);

export const imovel_midias = pgTable(
	"imovel_midias",
	{
		id: uuid().defaultRandom().primaryKey().notNull(),
		imovel_id: uuid().notNull(),
		url: text().notNull(),
		tipo: varchar({ length: 30 }).default("video"),
		ordem: smallint().default(0),
		criado_em: timestamp({ withTimezone: true, mode: "date" }).defaultNow().notNull(),
	},
	(table) => [
		foreignKey({
			columns: [table.imovel_id],
			foreignColumns: [imoveis.id],
			name: "imovel_midias_imovel_id_fkey",
		}).onDelete("cascade"),
	],
);

export const imovel_proprietarios = pgTable(
	"imovel_proprietarios",
	{
		id: uuid().defaultRandom().primaryKey().notNull(),
		imovel_id: uuid().notNull(),
		contato_id: uuid().notNull(),
		percentual: numeric({ precision: 5, scale: 2 }).default("100.00"),
		criado_em: timestamp({ withTimezone: true, mode: "date" }).defaultNow().notNull(),
	},
	(table) => [
		foreignKey({
			columns: [table.imovel_id],
			foreignColumns: [imoveis.id],
			name: "imovel_proprietarios_imovel_id_fkey",
		}).onDelete("cascade"),
		foreignKey({
			columns: [table.contato_id],
			foreignColumns: [contatos.id],
			name: "imovel_proprietarios_contato_id_fkey",
		}).onDelete("cascade"),
		unique("imovel_proprietarios_imovel_id_contato_id_key").on(table.imovel_id, table.contato_id),
	],
);

export const imovel_historico = pgTable(
	"imovel_historico",
	{
		id: bigserial({ mode: "bigint" }).primaryKey().notNull(),
		imovel_id: uuid().notNull(),
		campos: text().array().notNull(),
		criado_em: timestamp({ withTimezone: true, mode: "date" }).defaultNow().notNull(),
	},
	(table) => [
		index("imovel_historico_imovel_id_criado_em_idx").using(
			"btree",
			table.imovel_id,
			table.criado_em.desc().nullsFirst(),
		),
		foreignKey({
			columns: [table.imovel_id],
			foreignColumns: [imoveis.id],
			name: "imovel_historico_imovel_id_fkey",
		}).onDelete("cascade"),
	],
);

export const imovel_documentos = pgTable(
	"imovel_documentos",
	{
		id: uuid().defaultRandom().primaryKey().notNull(),
		imovel_id: uuid().notNull(),
		tipo: varchar({ length: 30 }).notNull(),
		nome: varchar({ length: 160 }).notNull(),
		objeto_id: uuid().notNull(),
		criado_por: uuid().notNull(),
		criado_em: timestamp({ withTimezone: true, mode: "date" }).defaultNow().notNull(),
	},
	(table) => [
		index("imovel_documentos_imovel_id_idx").using("btree", table.imovel_id),
		foreignKey({
			columns: [table.imovel_id],
			foreignColumns: [imoveis.id],
			name: "imovel_documentos_imovel_id_fkey",
		}).onDelete("cascade"),
		foreignKey({
			columns: [table.objeto_id],
			foreignColumns: [objetos.id],
			name: "imovel_documentos_objeto_id_fkey",
		}).onDelete("restrict"),
		index("imovel_documentos_objeto").using("btree", table.objeto_id),
		foreignKey({
			columns: [table.criado_por],
			foreignColumns: [usuarios.id],
			name: "imovel_documentos_criado_por_fkey",
		}),
		check(
			"imovel_documentos_tipo_check",
			sql`tipo IN ('termo_venda', 'termo_locacao', 'overlay', 'ficha_cadastral', 'contrato', 'inteiro_teor', 'outros')`,
		),
	],
);

export const imovel_caracteristicas = pgTable(
	"imovel_caracteristicas",
	{
		imovel_id: uuid().notNull(),
		caracteristica_codigo: varchar({ length: 80 }).notNull(),
	},
	(table) => [
		index("idx_caracteristica_imoveis").using(
			"btree",
			table.caracteristica_codigo,
			table.imovel_id,
		),
		foreignKey({
			columns: [table.imovel_id],
			foreignColumns: [imoveis.id],
			name: "imovel_caracteristicas_imovel_id_fkey",
		}).onDelete("cascade"),
		foreignKey({
			columns: [table.caracteristica_codigo],
			foreignColumns: [caracteristicas.codigo],
			name: "imovel_caracteristicas_caracteristica_codigo_fkey",
		}),
		primaryKey({
			columns: [table.imovel_id, table.caracteristica_codigo],
			name: "imovel_caracteristicas_pkey",
		}),
	],
);
