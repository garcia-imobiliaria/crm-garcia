CREATE TABLE "areas_mapeadas" (
	"id" uuid PRIMARY KEY NOT NULL,
	"criador_id" uuid NOT NULL,
	"compartilhada" boolean DEFAULT false NOT NULL,
	"versao" integer DEFAULT 1 NOT NULL,
	"nome" text NOT NULL,
	"pontos" jsonb NOT NULL,
	"cor" text NOT NULL,
	"opacidade" integer NOT NULL,
	"pasta" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "revisoes_mapeamento" (
	"area_id" uuid NOT NULL,
	"versao" integer NOT NULL,
	"dados" jsonb NOT NULL,
	"autor_id" uuid NOT NULL,
	"data" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "revisoes_mapeamento_area_id_versao_pk" PRIMARY KEY("area_id","versao")
);
--> statement-breakpoint
ALTER TABLE "areas_mapeadas" ADD CONSTRAINT "areas_mapeadas_criador_id_usuarios_id_fk" FOREIGN KEY ("criador_id") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "revisoes_mapeamento" ADD CONSTRAINT "revisoes_mapeamento_area_id_areas_mapeadas_id_fk" FOREIGN KEY ("area_id") REFERENCES "public"."areas_mapeadas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "revisoes_mapeamento" ADD CONSTRAINT "revisoes_mapeamento_autor_id_usuarios_id_fk" FOREIGN KEY ("autor_id") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;