ALTER TABLE "imovel_fotos" ALTER COLUMN "url" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "imovel_fotos" drop column "url";--> statement-breakpoint
ALTER TABLE "imovel_fotos" ADD COLUMN "url" text GENERATED ALWAYS AS (COALESCE(link, '/api/fotos/' || objeto_id::text)) STORED;--> statement-breakpoint
ALTER TABLE "arquivo_eventos" ADD CONSTRAINT "arquivo_eventos_sem_fotos" CHECK (NOT (dados ? 'fotos'));--> statement-breakpoint
ALTER TABLE "imovel_fotos" ADD CONSTRAINT "imovel_fotos_origem_check" CHECK ((objeto_id IS NULL) <> (link IS NULL));