-- Apply the requested default to new agreements only; historical data stays intact.
UPDATE contrato_configuracao
SET dados = jsonb_set(dados, '{indice_reajuste}', '"Todos"'::jsonb),
    versao = versao + 1, atualizado_em = now()
WHERE id = 1;
