ALTER TABLE "contrato_arquivos" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
DROP TABLE "contrato_arquivos" CASCADE;--> statement-breakpoint
ALTER TABLE "contato_documentos" DROP CONSTRAINT "contato_documentos_conteudo_check";--> statement-breakpoint
ALTER TABLE "contato_fotos" DROP CONSTRAINT "contato_fotos_conteudo_check";--> statement-breakpoint
ALTER TABLE "imovel_documentos" DROP CONSTRAINT "imovel_documentos_conteudo_check";--> statement-breakpoint
ALTER TABLE "contato_documentos" DROP COLUMN "conteudo";--> statement-breakpoint
ALTER TABLE "contato_fotos" DROP COLUMN "conteudo";--> statement-breakpoint
ALTER TABLE "imovel_documentos" DROP COLUMN "conteudo";