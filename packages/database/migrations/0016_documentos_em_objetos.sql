CREATE TABLE "contrato_documentos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"contrato_id" uuid NOT NULL,
	"versao" integer NOT NULL,
	"nome" text NOT NULL,
	"mime" text NOT NULL,
	"objeto_id" uuid NOT NULL,
	"criado_por" uuid NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"categoria" text DEFAULT 'contrato' NOT NULL,
	CONSTRAINT "contrato_documentos_categoria_check" CHECK (categoria IN ('contrato', 'administracao', 'vistoria_entrada', 'vistoria_saida')),
	CONSTRAINT "contrato_documentos_mime_check" CHECK (mime = ANY (ARRAY['application/pdf'::text, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'::text]))
);
--> statement-breakpoint
ALTER TABLE "contato_documentos" ADD COLUMN "objeto_id" uuid NOT NULL;--> statement-breakpoint
ALTER TABLE "contato_fotos" ADD COLUMN "objeto_id" uuid NOT NULL;--> statement-breakpoint
ALTER TABLE "imovel_documentos" ADD COLUMN "objeto_id" uuid NOT NULL;--> statement-breakpoint
ALTER TABLE "contrato_documentos" ADD CONSTRAINT "contrato_documentos_contrato_id_fkey" FOREIGN KEY ("contrato_id") REFERENCES "public"."contratos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contrato_documentos" ADD CONSTRAINT "contrato_documentos_objeto_id_fkey" FOREIGN KEY ("objeto_id") REFERENCES "public"."objetos"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contrato_documentos" ADD CONSTRAINT "contrato_documentos_criado_por_fkey" FOREIGN KEY ("criado_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "contrato_documentos_contrato" ON "contrato_documentos" USING btree ("contrato_id");--> statement-breakpoint
CREATE INDEX "contrato_documentos_categoria" ON "contrato_documentos" USING btree ("contrato_id","categoria","criado_em" DESC NULLS LAST,"id" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "contrato_documentos_objeto" ON "contrato_documentos" USING btree ("objeto_id");--> statement-breakpoint
ALTER TABLE "contato_documentos" ADD CONSTRAINT "contato_documentos_objeto_id_fkey" FOREIGN KEY ("objeto_id") REFERENCES "public"."objetos"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contato_fotos" ADD CONSTRAINT "contato_fotos_objeto_id_fkey" FOREIGN KEY ("objeto_id") REFERENCES "public"."objetos"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "imovel_documentos" ADD CONSTRAINT "imovel_documentos_objeto_id_fkey" FOREIGN KEY ("objeto_id") REFERENCES "public"."objetos"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "contato_documentos_objeto" ON "contato_documentos" USING btree ("objeto_id");--> statement-breakpoint
CREATE INDEX "contato_fotos_objeto" ON "contato_fotos" USING btree ("objeto_id");--> statement-breakpoint
CREATE INDEX "imovel_documentos_objeto" ON "imovel_documentos" USING btree ("objeto_id");