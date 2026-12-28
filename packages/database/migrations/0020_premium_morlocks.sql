ALTER TABLE "solicitacoes_edicao" ADD COLUMN "motivo_recusa" text;--> statement-breakpoint
ALTER TABLE "solicitacoes_edicao" ADD COLUMN "visto_em" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "solicitacoes_exclusao" ADD COLUMN "motivo_recusa" text;--> statement-breakpoint
ALTER TABLE "solicitacoes_exclusao" ADD COLUMN "visto_em" timestamp with time zone;