-- As decisões tomadas antes de existir o aviso de decisão nova contam como vistas, para o corretor
-- não receber de uma vez o histórico inteiro. Os pedidos pendentes ficam como estão: a decisão
-- deles será nova.
UPDATE "solicitacoes_edicao" SET "visto_em" = COALESCE("revisado_em", now())
WHERE "status" <> 'pendente' AND "visto_em" IS NULL;--> statement-breakpoint
UPDATE "solicitacoes_exclusao" SET "visto_em" = COALESCE("revisado_em", now())
WHERE "status" <> 'pendente' AND "visto_em" IS NULL;
