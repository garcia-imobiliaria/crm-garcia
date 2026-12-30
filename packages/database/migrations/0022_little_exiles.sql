CREATE TABLE "imovel_acessos_diarios" (
	"imovel_id" uuid NOT NULL,
	"dia" date NOT NULL,
	"visualizacoes" integer DEFAULT 0 NOT NULL,
	"contatos" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "imovel_acessos_diarios_imovel_id_dia_pk" PRIMARY KEY("imovel_id","dia")
);
--> statement-breakpoint
CREATE TABLE "site_acessos_diarios" (
	"dia" date PRIMARY KEY NOT NULL,
	"visualizacoes" integer DEFAULT 0 NOT NULL,
	"contatos" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
ALTER TABLE "imovel_acessos_diarios" ADD CONSTRAINT "imovel_acessos_diarios_imovel_id_imoveis_id_fk" FOREIGN KEY ("imovel_id") REFERENCES "public"."imoveis"("id") ON DELETE cascade ON UPDATE no action;