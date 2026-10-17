CREATE TABLE "arquivo_eventos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"imovel_id" uuid,
	"dados" jsonb NOT NULL,
	"data_evento" date NOT NULL,
	"origem" varchar(30) NOT NULL,
	"criado_por" uuid NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"comissao" numeric(14, 2),
	"reaberto_imovel_id" uuid,
	"reaberto_em" timestamp with time zone,
	CONSTRAINT "arquivo_eventos_origem_check" CHECK (origem IN ('imobiliaria', 'concorrente', 'externo')),
	CONSTRAINT "arquivo_eventos_comissao_check" CHECK (comissao >= (0)::numeric)
);
--> statement-breakpoint
CREATE TABLE "caracteristicas" (
	"codigo" varchar(80) PRIMARY KEY NOT NULL,
	"nome" varchar(120) NOT NULL,
	"categoria" varchar(20) NOT NULL,
	"grupo" varchar(60) NOT NULL,
	"grupos_tipo" text[] DEFAULT '{}' NOT NULL,
	"ordem" smallint DEFAULT 0 NOT NULL,
	"ativo" boolean DEFAULT true NOT NULL,
	CONSTRAINT "caracteristicas_categoria_check" CHECK (categoria IN ('imovel', 'condominio', 'gerais'))
);
--> statement-breakpoint
CREATE TABLE "contato_chaves" (
	"tipo" text NOT NULL,
	"valor" text NOT NULL,
	"contato_id" uuid NOT NULL,
	CONSTRAINT "contato_chaves_pkey" PRIMARY KEY("tipo","valor")
);
--> statement-breakpoint
CREATE TABLE "contato_conjuges" (
	"contato_id" uuid PRIMARY KEY NOT NULL,
	"parceiro_id" uuid NOT NULL,
	"relacao_id" uuid NOT NULL,
	CONSTRAINT "contato_conjuges_check" CHECK (contato_id <> parceiro_id)
);
--> statement-breakpoint
CREATE TABLE "contato_documentos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"contato_id" uuid NOT NULL,
	"nome" varchar(160) NOT NULL,
	"tipo" text NOT NULL,
	"mime" text NOT NULL,
	"conteudo" "bytea" NOT NULL,
	"criado_por" uuid NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"sem_vinculo_desde" timestamp with time zone,
	CONSTRAINT "contato_documentos_tipo_check" CHECK (tipo = ANY (ARRAY['identidade'::text, 'residencia'::text, 'renda'::text, 'outros'::text])),
	CONSTRAINT "contato_documentos_mime_check" CHECK (mime = ANY (ARRAY['application/pdf'::text, 'image/jpeg'::text, 'image/png'::text, 'image/webp'::text])),
	CONSTRAINT "contato_documentos_conteudo_check" CHECK ((octet_length(conteudo) >= 1) AND (octet_length(conteudo) <= 10485760))
);
--> statement-breakpoint
CREATE TABLE "contato_fotos" (
	"contato_id" uuid PRIMARY KEY NOT NULL,
	"mime" text NOT NULL,
	"conteudo" "bytea" NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "contato_fotos_mime_check" CHECK (mime = ANY (ARRAY['image/jpeg'::text, 'image/png'::text, 'image/webp'::text])),
	CONSTRAINT "contato_fotos_conteudo_check" CHECK ((octet_length(conteudo) >= 1) AND (octet_length(conteudo) <= 2097152))
);
--> statement-breakpoint
CREATE TABLE "contato_historico" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"contato_id" uuid NOT NULL,
	"campos" text[] DEFAULT '{}' NOT NULL,
	"texto" varchar(2000),
	"criado_por" uuid,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "contato_imoveis" (
	"contato_id" uuid NOT NULL,
	"imovel_id" uuid NOT NULL,
	"papel" text NOT NULL,
	CONSTRAINT "contato_imoveis_pkey" PRIMARY KEY("contato_id","imovel_id","papel"),
	CONSTRAINT "contato_imoveis_papel_check" CHECK (papel = ANY (ARRAY['inquilino'::text, 'fiador'::text, 'interessado'::text, 'comprador'::text]))
);
--> statement-breakpoint
CREATE TABLE "contato_relacoes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"origem" uuid NOT NULL,
	"destino" uuid NOT NULL,
	"tipo" text NOT NULL,
	CONSTRAINT "contato_relacoes_check" CHECK (origem <> destino)
);
--> statement-breakpoint
CREATE TABLE "contatos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"imobzi_id" varchar(50),
	"nome" varchar(200) NOT NULL,
	"tipo_pessoa" varchar(20) DEFAULT 'fisica',
	"telefone" varchar(30),
	"email" varchar(150),
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"criado_por" uuid,
	"conjuge_nome" varchar(160),
	"cpf" varchar(20),
	"cnpj" varchar(20),
	"rg" varchar(30),
	"papeis" text[] DEFAULT '{}' NOT NULL,
	"sexo" text,
	"telefones" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"endereco" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"dados_bancarios" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"privado" boolean DEFAULT true NOT NULL,
	"acesso_usuarios" uuid[] DEFAULT '{}' NOT NULL,
	"bloqueados" uuid[] DEFAULT '{}' NOT NULL,
	"nacionalidade" text,
	"estado_civil" text,
	"profissao" text,
	"orgao_expedidor" text,
	CONSTRAINT "contatos_imobzi_id_key" UNIQUE("imobzi_id"),
	CONSTRAINT "contatos_tipo_pessoa_check" CHECK (tipo_pessoa IN ('fisica', 'juridica')),
	CONSTRAINT "contatos_sexo_check" CHECK (sexo = ANY (ARRAY['masculino'::text, 'feminino'::text, 'outro'::text, 'nao_informado'::text]))
);
--> statement-breakpoint
CREATE TABLE "contrato_arquivos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"contrato_id" uuid NOT NULL,
	"versao" integer NOT NULL,
	"nome" text NOT NULL,
	"mime" text NOT NULL,
	"conteudo" "bytea" NOT NULL,
	"criado_por" uuid NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "contrato_arquivos_mime_check" CHECK (mime = ANY (ARRAY['application/pdf'::text, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'::text])),
	CONSTRAINT "contrato_arquivos_conteudo_check" CHECK ((octet_length(conteudo) >= 1) AND (octet_length(conteudo) <= 10485760))
);
--> statement-breakpoint
CREATE TABLE "contrato_configuracao" (
	"id" integer PRIMARY KEY NOT NULL,
	"dados" jsonb NOT NULL,
	"versao" integer DEFAULT 1 NOT NULL,
	"atualizado_por" uuid,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "contrato_configuracao_id_check" CHECK (id = 1)
);
--> statement-breakpoint
CREATE TABLE "contrato_versoes" (
	"contrato_id" uuid NOT NULL,
	"versao" integer NOT NULL,
	"dados" jsonb NOT NULL,
	"criado_por" uuid NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "contrato_versoes_pkey" PRIMARY KEY("contrato_id","versao")
);
--> statement-breakpoint
CREATE TABLE "contratos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"criado_por" uuid NOT NULL,
	"imovel_id" uuid NOT NULL,
	"titulo" text NOT NULL,
	"dados" jsonb NOT NULL,
	"versao" integer DEFAULT 1 NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"excluido_em" timestamp with time zone,
	"excluido_por" uuid
);
--> statement-breakpoint
CREATE TABLE "imoveis" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"codigo_referencia" varchar(20),
	"titulo" varchar(200),
	"descricao" text,
	"tipo_imovel" varchar(50) NOT NULL,
	"finalidade" varchar(30) NOT NULL,
	"status" varchar(20) DEFAULT 'disponivel' NOT NULL,
	"cep" varchar(9),
	"logradouro" varchar(200),
	"numero" varchar(20),
	"complemento" varchar(100),
	"bairro" varchar(100),
	"cidade" varchar(100),
	"estado" char(2),
	"latitude" numeric(10, 7),
	"longitude" numeric(10, 7),
	"valor_venda" numeric(14, 2),
	"valor_aluguel" numeric(14, 2),
	"valor_condominio" numeric(14, 2),
	"valor_iptu" numeric(14, 2),
	"area_util" numeric(10, 2),
	"area_total" numeric(10, 2),
	"quartos" smallint DEFAULT 0,
	"suites" smallint DEFAULT 0,
	"banheiros" smallint DEFAULT 0,
	"vagas_garagem" smallint DEFAULT 0,
	"mobiliado" boolean DEFAULT false,
	"aceita_pet" boolean DEFAULT false,
	"ano_construcao" smallint,
	"publicado_site" boolean DEFAULT false,
	"destaque" boolean DEFAULT false,
	"slug" varchar(220),
	"criado_por" uuid,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"imobzi_id" varchar(50),
	"ativo" boolean DEFAULT true,
	"situacao" varchar(30),
	"exclusividade" boolean DEFAULT false,
	"tem_placa" boolean DEFAULT false,
	"privado" boolean DEFAULT false,
	"codigo_alternativo" varchar(50),
	"quadra_bloco" varchar(50),
	"area_terreno" numeric(10, 2),
	"andares" smallint,
	"elevadores" smallint,
	"nome_condominio" varchar(150),
	"medida_frente" numeric(10, 2),
	"medida_fundo" numeric(10, 2),
	"medida_direita" numeric(10, 2),
	"medida_esquerda" numeric(10, 2),
	"medida_raio" numeric(10, 2),
	"unidade_medida_terreno" varchar(20),
	"parcelas_iptu" smallint,
	"titulo_site" varchar(200),
	"meta_descricao_site" varchar(300),
	"mostrar_valor_site" boolean DEFAULT true,
	"link_anuncio_externo" text,
	"em_condominio" boolean,
	"valor_temporada" numeric(14, 2),
	"visivel_corretores" boolean DEFAULT false NOT NULL,
	"numero_apartamento" varchar(20),
	"andar" smallint,
	"exclusividade_captacao" boolean DEFAULT false NOT NULL,
	"exclusividade_venda" boolean DEFAULT false NOT NULL,
	"publicar_portais" boolean DEFAULT false NOT NULL,
	"dados_complementares" jsonb DEFAULT '{}'::jsonb NOT NULL,
	CONSTRAINT "imoveis_codigo_referencia_key" UNIQUE("codigo_referencia"),
	CONSTRAINT "imoveis_slug_key" UNIQUE("slug"),
	CONSTRAINT "imoveis_imobzi_id_key" UNIQUE("imobzi_id"),
	CONSTRAINT "imoveis_status_check" CHECK (status IN ('disponivel', 'reservado', 'alugado', 'vendido', 'inativo')),
	CONSTRAINT "imoveis_finalidade_check" CHECK (finalidade IN ('venda', 'aluguel', 'venda_aluguel', 'temporada', 'venda_temporada', 'aluguel_temporada', 'venda_aluguel_temporada')),
	CONSTRAINT "imoveis_valor_temporada_check" CHECK ((valor_temporada IS NULL) OR ((valor_temporada >= (0)::numeric) AND (valor_temporada <> 'NaN'::numeric))),
	CONSTRAINT "imoveis_andar_check" CHECK (andar >= 0),
	CONSTRAINT "imoveis_dados_complementares_check" CHECK (jsonb_typeof(dados_complementares) = 'object'::text),
	CONSTRAINT "imoveis_dados_complementares_sem_duplicados" CHECK (NOT (dados_complementares ?| ARRAY['area_terreno'::text, 'etapa'::text, 'proprietarios'::text, 'proprietario_id'::text])),
	CONSTRAINT "imoveis_situacao_check" CHECK (situacao IN ('lancamento', 'em_construcao', 'pronto'))
);
--> statement-breakpoint
CREATE TABLE "imovel_caracteristicas" (
	"imovel_id" uuid NOT NULL,
	"caracteristica_codigo" varchar(80) NOT NULL,
	CONSTRAINT "imovel_caracteristicas_pkey" PRIMARY KEY("imovel_id","caracteristica_codigo")
);
--> statement-breakpoint
CREATE TABLE "imovel_documentos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"imovel_id" uuid NOT NULL,
	"tipo" varchar(30) NOT NULL,
	"nome" varchar(160) NOT NULL,
	"conteudo" "bytea" NOT NULL,
	"criado_por" uuid NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "imovel_documentos_tipo_check" CHECK (tipo IN ('termo_venda', 'termo_locacao', 'overlay', 'ficha_cadastral', 'contrato', 'inteiro_teor', 'outros')),
	CONSTRAINT "imovel_documentos_conteudo_check" CHECK (octet_length(conteudo) <= 10485760)
);
--> statement-breakpoint
CREATE TABLE "imovel_fotos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"imovel_id" uuid NOT NULL,
	"url" text NOT NULL,
	"ordem" smallint DEFAULT 0 NOT NULL,
	"is_capa" boolean DEFAULT false NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"titulo" varchar(160)
);
--> statement-breakpoint
CREATE TABLE "imovel_historico" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"imovel_id" uuid NOT NULL,
	"campos" text[] NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "imovel_midias" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"imovel_id" uuid NOT NULL,
	"url" text NOT NULL,
	"tipo" varchar(30) DEFAULT 'video',
	"ordem" smallint DEFAULT 0,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "imovel_proprietarios" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"imovel_id" uuid NOT NULL,
	"contato_id" uuid NOT NULL,
	"percentual" numeric(5, 2) DEFAULT '100.00',
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "imovel_proprietarios_imovel_id_contato_id_key" UNIQUE("imovel_id","contato_id")
);
--> statement-breakpoint
CREATE TABLE "solicitacoes_edicao" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"imovel_id" uuid,
	"titulo_imovel" text NOT NULL,
	"solicitado_por" uuid NOT NULL,
	"alteracoes" jsonb NOT NULL,
	"base" jsonb NOT NULL,
	"status" text DEFAULT 'pendente' NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"revisado_por" uuid,
	"revisado_em" timestamp with time zone,
	CONSTRAINT "solicitacoes_edicao_status_check" CHECK (status = ANY (ARRAY['pendente'::text, 'aprovada'::text, 'negada'::text]))
);
--> statement-breakpoint
CREATE TABLE "solicitacoes_exclusao" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"imovel_id" uuid,
	"codigo_referencia" varchar(20),
	"titulo_imovel" varchar(200) NOT NULL,
	"solicitado_por" uuid NOT NULL,
	"motivo" text,
	"status" varchar(20) DEFAULT 'pendente' NOT NULL,
	"revisado_por" uuid,
	"revisado_em" timestamp with time zone,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "solicitacoes_exclusao_status_check" CHECK (status IN ('pendente', 'aprovada', 'negada')),
	CONSTRAINT "solicitacoes_exclusao_check" CHECK ((((status)::text = 'pendente'::text) AND (revisado_por IS NULL) AND (revisado_em IS NULL)) OR (((status)::text <> 'pendente'::text) AND (revisado_por IS NOT NULL) AND (revisado_em IS NOT NULL)))
);
--> statement-breakpoint
CREATE TABLE "usuario_aceites" (
	"usuario_id" uuid NOT NULL,
	"versao" char(64) NOT NULL,
	"termos_url" text NOT NULL,
	"privacidade_url" text NOT NULL,
	"aceito_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "usuario_aceites_pkey" PRIMARY KEY("usuario_id","versao")
);
--> statement-breakpoint
CREATE TABLE "usuario_recuperacoes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"usuario_id" uuid NOT NULL,
	"token_hash" char(64) NOT NULL,
	"expira_em" timestamp with time zone NOT NULL,
	"usado_em" timestamp with time zone,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "usuario_recuperacoes_token_hash_key" UNIQUE("token_hash")
);
--> statement-breakpoint
CREATE TABLE "usuarios" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"nome" varchar(150) NOT NULL,
	"email" varchar(150) NOT NULL,
	"senha_hash" text NOT NULL,
	"perfil" varchar(20) DEFAULT 'corretor' NOT NULL,
	"ativo" boolean DEFAULT true NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"versao_sessao" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "usuarios_email_key" UNIQUE("email"),
	CONSTRAINT "usuarios_perfil_check" CHECK (perfil IN ('administrador', 'gerente', 'corretor', 'marketing', 'financeiro'))
);
--> statement-breakpoint
ALTER TABLE "arquivo_eventos" ADD CONSTRAINT "arquivo_eventos_imovel_id_fkey" FOREIGN KEY ("imovel_id") REFERENCES "public"."imoveis"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "arquivo_eventos" ADD CONSTRAINT "arquivo_eventos_criado_por_fkey" FOREIGN KEY ("criado_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "arquivo_eventos" ADD CONSTRAINT "arquivo_eventos_reaberto_imovel_id_fkey" FOREIGN KEY ("reaberto_imovel_id") REFERENCES "public"."imoveis"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contato_chaves" ADD CONSTRAINT "contato_chaves_contato_id_fkey" FOREIGN KEY ("contato_id") REFERENCES "public"."contatos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contato_conjuges" ADD CONSTRAINT "contato_conjuges_contato_id_fkey" FOREIGN KEY ("contato_id") REFERENCES "public"."contatos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contato_conjuges" ADD CONSTRAINT "contato_conjuges_parceiro_id_fkey" FOREIGN KEY ("parceiro_id") REFERENCES "public"."contatos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contato_conjuges" ADD CONSTRAINT "contato_conjuges_relacao_id_fkey" FOREIGN KEY ("relacao_id") REFERENCES "public"."contato_relacoes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contato_documentos" ADD CONSTRAINT "contato_documentos_contato_id_fkey" FOREIGN KEY ("contato_id") REFERENCES "public"."contatos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contato_documentos" ADD CONSTRAINT "contato_documentos_criado_por_fkey" FOREIGN KEY ("criado_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contato_fotos" ADD CONSTRAINT "contato_fotos_contato_id_fkey" FOREIGN KEY ("contato_id") REFERENCES "public"."contatos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contato_historico" ADD CONSTRAINT "contato_historico_contato_id_fkey" FOREIGN KEY ("contato_id") REFERENCES "public"."contatos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contato_historico" ADD CONSTRAINT "contato_historico_criado_por_fkey" FOREIGN KEY ("criado_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contato_imoveis" ADD CONSTRAINT "contato_imoveis_contato_id_fkey" FOREIGN KEY ("contato_id") REFERENCES "public"."contatos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contato_imoveis" ADD CONSTRAINT "contato_imoveis_imovel_id_fkey" FOREIGN KEY ("imovel_id") REFERENCES "public"."imoveis"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contato_relacoes" ADD CONSTRAINT "contato_relacoes_origem_fkey" FOREIGN KEY ("origem") REFERENCES "public"."contatos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contato_relacoes" ADD CONSTRAINT "contato_relacoes_destino_fkey" FOREIGN KEY ("destino") REFERENCES "public"."contatos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contatos" ADD CONSTRAINT "contatos_criado_por_fkey" FOREIGN KEY ("criado_por") REFERENCES "public"."usuarios"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contrato_arquivos" ADD CONSTRAINT "contrato_arquivos_contrato_id_fkey" FOREIGN KEY ("contrato_id") REFERENCES "public"."contratos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contrato_arquivos" ADD CONSTRAINT "contrato_arquivos_criado_por_fkey" FOREIGN KEY ("criado_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contrato_configuracao" ADD CONSTRAINT "contrato_configuracao_atualizado_por_fkey" FOREIGN KEY ("atualizado_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contrato_versoes" ADD CONSTRAINT "contrato_versoes_contrato_id_fkey" FOREIGN KEY ("contrato_id") REFERENCES "public"."contratos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contrato_versoes" ADD CONSTRAINT "contrato_versoes_criado_por_fkey" FOREIGN KEY ("criado_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contratos" ADD CONSTRAINT "contratos_criado_por_fkey" FOREIGN KEY ("criado_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contratos" ADD CONSTRAINT "contratos_imovel_id_fkey" FOREIGN KEY ("imovel_id") REFERENCES "public"."imoveis"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contratos" ADD CONSTRAINT "contratos_excluido_por_fkey" FOREIGN KEY ("excluido_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "imovel_caracteristicas" ADD CONSTRAINT "imovel_caracteristicas_imovel_id_fkey" FOREIGN KEY ("imovel_id") REFERENCES "public"."imoveis"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "imovel_caracteristicas" ADD CONSTRAINT "imovel_caracteristicas_caracteristica_codigo_fkey" FOREIGN KEY ("caracteristica_codigo") REFERENCES "public"."caracteristicas"("codigo") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "imovel_documentos" ADD CONSTRAINT "imovel_documentos_imovel_id_fkey" FOREIGN KEY ("imovel_id") REFERENCES "public"."imoveis"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "imovel_documentos" ADD CONSTRAINT "imovel_documentos_criado_por_fkey" FOREIGN KEY ("criado_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "imovel_fotos" ADD CONSTRAINT "imovel_fotos_imovel_id_fkey" FOREIGN KEY ("imovel_id") REFERENCES "public"."imoveis"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "imovel_historico" ADD CONSTRAINT "imovel_historico_imovel_id_fkey" FOREIGN KEY ("imovel_id") REFERENCES "public"."imoveis"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "imovel_midias" ADD CONSTRAINT "imovel_midias_imovel_id_fkey" FOREIGN KEY ("imovel_id") REFERENCES "public"."imoveis"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "imovel_proprietarios" ADD CONSTRAINT "imovel_proprietarios_imovel_id_fkey" FOREIGN KEY ("imovel_id") REFERENCES "public"."imoveis"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "imovel_proprietarios" ADD CONSTRAINT "imovel_proprietarios_contato_id_fkey" FOREIGN KEY ("contato_id") REFERENCES "public"."contatos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "solicitacoes_edicao" ADD CONSTRAINT "solicitacoes_edicao_imovel_id_fkey" FOREIGN KEY ("imovel_id") REFERENCES "public"."imoveis"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "solicitacoes_edicao" ADD CONSTRAINT "solicitacoes_edicao_solicitado_por_fkey" FOREIGN KEY ("solicitado_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "solicitacoes_edicao" ADD CONSTRAINT "solicitacoes_edicao_revisado_por_fkey" FOREIGN KEY ("revisado_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "solicitacoes_exclusao" ADD CONSTRAINT "solicitacoes_exclusao_imovel_id_fkey" FOREIGN KEY ("imovel_id") REFERENCES "public"."imoveis"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "solicitacoes_exclusao" ADD CONSTRAINT "solicitacoes_exclusao_solicitado_por_fkey" FOREIGN KEY ("solicitado_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "solicitacoes_exclusao" ADD CONSTRAINT "solicitacoes_exclusao_revisado_por_fkey" FOREIGN KEY ("revisado_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "usuario_aceites" ADD CONSTRAINT "usuario_aceites_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuarios"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "usuario_recuperacoes" ADD CONSTRAINT "usuario_recuperacoes_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuarios"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "contato_documentos_contato" ON "contato_documentos" USING btree ("contato_id","criado_em");--> statement-breakpoint
CREATE INDEX "contato_documentos_retencao" ON "contato_documentos" USING btree ("sem_vinculo_desde") WHERE (sem_vinculo_desde IS NOT NULL);--> statement-breakpoint
CREATE INDEX "contato_historico_contato_id_criado_em_idx" ON "contato_historico" USING btree ("contato_id","criado_em" DESC NULLS FIRST);--> statement-breakpoint
CREATE UNIQUE INDEX "contato_relacoes_par" ON "contato_relacoes" USING btree (LEAST(origem, destino),GREATEST(origem, destino),tipo);--> statement-breakpoint
CREATE INDEX "contrato_arquivos_contrato" ON "contrato_arquivos" USING btree ("contrato_id");--> statement-breakpoint
CREATE INDEX "contratos_criador" ON "contratos" USING btree ("criado_por");--> statement-breakpoint
CREATE UNIQUE INDEX "contratos_imovel_ativo" ON "contratos" USING btree ("imovel_id") WHERE (excluido_em IS NULL);--> statement-breakpoint
CREATE INDEX "idx_imoveis_cidade_bairro" ON "imoveis" USING btree ("cidade","bairro");--> statement-breakpoint
CREATE INDEX "idx_imoveis_finalidade" ON "imoveis" USING btree ("finalidade");--> statement-breakpoint
CREATE INDEX "idx_imoveis_imobzi_id" ON "imoveis" USING btree ("imobzi_id");--> statement-breakpoint
CREATE INDEX "idx_imoveis_publicado_site" ON "imoveis" USING btree ("publicado_site") WHERE (publicado_site = true);--> statement-breakpoint
CREATE INDEX "idx_imoveis_status" ON "imoveis" USING btree ("status");--> statement-breakpoint
CREATE INDEX "idx_imoveis_tipo" ON "imoveis" USING btree ("tipo_imovel");--> statement-breakpoint
CREATE INDEX "idx_imoveis_valores" ON "imoveis" USING btree ("valor_venda","valor_aluguel");--> statement-breakpoint
CREATE INDEX "idx_caracteristica_imoveis" ON "imovel_caracteristicas" USING btree ("caracteristica_codigo","imovel_id");--> statement-breakpoint
CREATE INDEX "imovel_documentos_imovel_id_idx" ON "imovel_documentos" USING btree ("imovel_id");--> statement-breakpoint
CREATE UNIQUE INDEX "idx_imovel_uma_capa" ON "imovel_fotos" USING btree ("imovel_id") WHERE (is_capa = true);--> statement-breakpoint
CREATE INDEX "imovel_historico_imovel_id_criado_em_idx" ON "imovel_historico" USING btree ("imovel_id","criado_em" DESC NULLS FIRST);--> statement-breakpoint
CREATE UNIQUE INDEX "edicao_pendente_usuario" ON "solicitacoes_edicao" USING btree ("imovel_id","solicitado_por") WHERE (status = 'pendente'::text);--> statement-breakpoint
CREATE INDEX "edicao_status_data" ON "solicitacoes_edicao" USING btree ("status","criado_em" DESC NULLS FIRST);--> statement-breakpoint
CREATE UNIQUE INDEX "idx_exclusao_pendente" ON "solicitacoes_exclusao" USING btree ("imovel_id") WHERE ((status)::text = 'pendente'::text);--> statement-breakpoint
CREATE INDEX "idx_exclusao_status" ON "solicitacoes_exclusao" USING btree ("status","criado_em");--> statement-breakpoint
CREATE INDEX "idx_recuperacoes_usuario" ON "usuario_recuperacoes" USING btree ("usuario_id");--> statement-breakpoint
CREATE UNIQUE INDEX "idx_usuarios_email_normalizado" ON "usuarios" USING btree (lower(TRIM(BOTH FROM email)));