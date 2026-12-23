CREATE TABLE "cadastro_documentos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"envio_id" uuid NOT NULL,
	"pessoa" text NOT NULL,
	"tipo" text NOT NULL,
	"nome" varchar(160) NOT NULL,
	"mime" text NOT NULL,
	"objeto_id" uuid NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "cadastro_documentos_pessoa_check" CHECK (pessoa IN ('principal', 'conjuge')),
	CONSTRAINT "cadastro_documentos_tipo_check" CHECK (tipo IN ('identidade', 'residencia', 'renda_ir', 'certidao_casamento')),
	CONSTRAINT "cadastro_documentos_mime_check" CHECK (mime IN ('application/pdf', 'image/jpeg', 'image/png', 'image/webp'))
);
--> statement-breakpoint
CREATE TABLE "cadastro_envios" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"link_id" uuid NOT NULL,
	"dados" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"status" text DEFAULT 'rascunho' NOT NULL,
	"enviado_em" timestamp with time zone,
	"contato_id" uuid,
	"revisado_por" uuid,
	"revisado_em" timestamp with time zone,
	"em_aprovacao_desde" timestamp with time zone,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "cadastro_envios_status_check" CHECK (status IN ('rascunho', 'pendente', 'aprovado', 'rejeitado'))
);
--> statement-breakpoint
CREATE TABLE "cadastro_links" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"token_hash" varchar(64) NOT NULL,
	"papel" text NOT NULL,
	"modalidade" text,
	"locatario_contato_id" uuid,
	"locatario_envio_id" uuid,
	"criado_por" uuid NOT NULL,
	"expira_em" timestamp with time zone NOT NULL,
	"revogado_em" timestamp with time zone,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "cadastro_links_token_hash_unique" UNIQUE("token_hash"),
	CONSTRAINT "cadastro_links_papel_check" CHECK (papel IN ('locatario', 'fiador')),
	CONSTRAINT "cadastro_links_modalidade_check" CHECK (modalidade IS NULL OR modalidade IN ('fiador', 'fianca_aluguel', 'caucao')),
	CONSTRAINT "cadastro_links_locatario_check" CHECK ((papel = 'locatario' AND modalidade IS NOT NULL AND locatario_contato_id IS NULL AND locatario_envio_id IS NULL) OR papel = 'fiador')
);
--> statement-breakpoint
ALTER TABLE "cadastro_documentos" ADD CONSTRAINT "cadastro_documentos_envio_id_cadastro_envios_id_fk" FOREIGN KEY ("envio_id") REFERENCES "public"."cadastro_envios"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cadastro_documentos" ADD CONSTRAINT "cadastro_documentos_objeto_id_objetos_id_fk" FOREIGN KEY ("objeto_id") REFERENCES "public"."objetos"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cadastro_envios" ADD CONSTRAINT "cadastro_envios_link_id_cadastro_links_id_fk" FOREIGN KEY ("link_id") REFERENCES "public"."cadastro_links"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cadastro_envios" ADD CONSTRAINT "cadastro_envios_contato_id_contatos_id_fk" FOREIGN KEY ("contato_id") REFERENCES "public"."contatos"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cadastro_envios" ADD CONSTRAINT "cadastro_envios_revisado_por_usuarios_id_fk" FOREIGN KEY ("revisado_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cadastro_links" ADD CONSTRAINT "cadastro_links_locatario_contato_id_contatos_id_fk" FOREIGN KEY ("locatario_contato_id") REFERENCES "public"."contatos"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cadastro_links" ADD CONSTRAINT "cadastro_links_locatario_envio_id_cadastro_envios_id_fk" FOREIGN KEY ("locatario_envio_id") REFERENCES "public"."cadastro_envios"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cadastro_links" ADD CONSTRAINT "cadastro_links_criado_por_usuarios_id_fk" FOREIGN KEY ("criado_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "cadastro_documentos_pessoa_tipo" ON "cadastro_documentos" USING btree ("envio_id","pessoa","tipo");--> statement-breakpoint
CREATE INDEX "cadastro_documentos_objeto" ON "cadastro_documentos" USING btree ("objeto_id");--> statement-breakpoint
CREATE UNIQUE INDEX "cadastro_envios_link" ON "cadastro_envios" USING btree ("link_id");--> statement-breakpoint
CREATE INDEX "cadastro_envios_status_data" ON "cadastro_envios" USING btree ("status","enviado_em");--> statement-breakpoint
CREATE INDEX "cadastro_links_criado_por" ON "cadastro_links" USING btree ("criado_por","criado_em");--> statement-breakpoint
CREATE INDEX "cadastro_links_locatario_envio" ON "cadastro_links" USING btree ("locatario_envio_id");