-- Preserva os códigos existentes e acrescenta as combinações com temporada.
ALTER TABLE imoveis ALTER COLUMN finalidade TYPE VARCHAR(30);
ALTER TABLE imoveis DROP CONSTRAINT imoveis_finalidade_check;
ALTER TABLE imoveis ADD CONSTRAINT imoveis_finalidade_check CHECK (
  finalidade IN ('venda', 'aluguel', 'venda_aluguel', 'temporada',
    'venda_temporada', 'aluguel_temporada', 'venda_aluguel_temporada')
);
ALTER TABLE imoveis ADD COLUMN valor_temporada NUMERIC(14, 2)
  CHECK (valor_temporada IS NULL OR (valor_temporada >= 0 AND valor_temporada <> 'NaN'::numeric));
COMMENT ON COLUMN imoveis.valor_temporada IS 'Valor de referência por diária; não representa reserva ou tarifa de calendário.';
