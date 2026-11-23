CREATE TABLE "areas_imoveis" (
	"area_id" uuid NOT NULL,
	"imovel_id" uuid NOT NULL,
	CONSTRAINT "areas_imoveis_area_id_imovel_id_pk" PRIMARY KEY("area_id","imovel_id")
);
--> statement-breakpoint
ALTER TABLE "areas_imoveis" ADD CONSTRAINT "areas_imoveis_area_id_areas_mapeadas_id_fk" FOREIGN KEY ("area_id") REFERENCES "public"."areas_mapeadas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "areas_imoveis" ADD CONSTRAINT "areas_imoveis_imovel_id_imoveis_id_fk" FOREIGN KEY ("imovel_id") REFERENCES "public"."imoveis"("id") ON DELETE cascade ON UPDATE no action;