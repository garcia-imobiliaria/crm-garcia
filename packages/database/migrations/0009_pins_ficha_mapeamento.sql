CREATE TABLE "pins_mapa" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"criador_id" uuid NOT NULL,
	"nome" text NOT NULL,
	"ponto" jsonb NOT NULL,
	"centro" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
ALTER TABLE "areas_mapeadas" ADD COLUMN "ficha" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "pins_mapa" ADD CONSTRAINT "pins_mapa_criador_id_usuarios_id_fk" FOREIGN KEY ("criador_id") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;