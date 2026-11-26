CREATE TABLE "arquivo_fotos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"evento_id" uuid NOT NULL,
	"objeto_id" uuid,
	"link" text,
	"url" text GENERATED ALWAYS AS (COALESCE(link, '/api/fotos/' || objeto_id::text)) STORED,
	"titulo" varchar(160),
	"ordem" smallint NOT NULL,
	"is_capa" boolean DEFAULT false NOT NULL,
	CONSTRAINT "arquivo_fotos_origem_check" CHECK ((objeto_id IS NULL) <> (link IS NULL))
);
--> statement-breakpoint
CREATE TABLE "objetos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"chave" text NOT NULL,
	"tipo" varchar(100) NOT NULL,
	"tamanho" bigint NOT NULL,
	"hash" char(64) NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "objetos_chave_key" UNIQUE("chave"),
	CONSTRAINT "objetos_tamanho_check" CHECK (tamanho > 0),
	CONSTRAINT "objetos_hash_check" CHECK (hash ~ '^[0-9a-f]{64}$')
);
--> statement-breakpoint
ALTER TABLE "imovel_fotos" ADD COLUMN "link" text;--> statement-breakpoint
ALTER TABLE "imovel_fotos" ADD COLUMN "objeto_id" uuid;--> statement-breakpoint
ALTER TABLE "arquivo_fotos" ADD CONSTRAINT "arquivo_fotos_evento_id_fkey" FOREIGN KEY ("evento_id") REFERENCES "public"."arquivo_eventos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "arquivo_fotos" ADD CONSTRAINT "arquivo_fotos_objeto_id_fkey" FOREIGN KEY ("objeto_id") REFERENCES "public"."objetos"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_arquivo_fotos_evento" ON "arquivo_fotos" USING btree ("evento_id");--> statement-breakpoint
CREATE INDEX "idx_arquivo_fotos_objeto" ON "arquivo_fotos" USING btree ("objeto_id");--> statement-breakpoint
CREATE UNIQUE INDEX "idx_arquivo_uma_capa" ON "arquivo_fotos" USING btree ("evento_id") WHERE (is_capa = true);--> statement-breakpoint
CREATE INDEX "idx_objetos_criado_em" ON "objetos" USING btree ("criado_em");--> statement-breakpoint
ALTER TABLE "imovel_fotos" ADD CONSTRAINT "imovel_fotos_objeto_id_fkey" FOREIGN KEY ("objeto_id") REFERENCES "public"."objetos"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_imovel_fotos_objeto" ON "imovel_fotos" USING btree ("objeto_id");