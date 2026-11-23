CREATE TABLE "imoveis_proprios_config" (
	"id" integer PRIMARY KEY NOT NULL,
	"versao" integer DEFAULT 1 NOT NULL,
	"regras" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"atualizado_por" uuid,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "imoveis_proprios_config_id_check" CHECK (id = 1)
);
--> statement-breakpoint
ALTER TABLE "imoveis_proprios_config" ADD CONSTRAINT "imoveis_proprios_config_atualizado_por_fkey" FOREIGN KEY ("atualizado_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;