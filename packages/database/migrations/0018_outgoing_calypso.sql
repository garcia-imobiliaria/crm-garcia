ALTER TABLE "cadastro_links" ADD COLUMN "token_cifrado" text;--> statement-breakpoint
ALTER TABLE "cadastro_links" ADD COLUMN "contato_id" uuid;--> statement-breakpoint
ALTER TABLE "cadastro_links" ADD CONSTRAINT "cadastro_links_contato_id_contatos_id_fk" FOREIGN KEY ("contato_id") REFERENCES "public"."contatos"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "cadastro_links_contato" ON "cadastro_links" USING btree ("contato_id");--> statement-breakpoint
CREATE INDEX "cadastro_links_locatario_contato" ON "cadastro_links" USING btree ("locatario_contato_id");--> statement-breakpoint
ALTER TABLE "cadastro_links" ADD CONSTRAINT "cadastro_links_contato_check" CHECK (contato_id IS NULL OR papel = 'locatario');