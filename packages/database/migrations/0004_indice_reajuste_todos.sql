-- "Todos" vira o índice padrão só dos contratos novos; versões gravadas ficam como estão.
UPDATE contrato_configuracao
SET dados = jsonb_set(dados, '{indice_reajuste}', '"Todos"'::jsonb),
	versao = versao + 1,
	atualizado_em = now()
WHERE id = 1;
