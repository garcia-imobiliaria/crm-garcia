-- A exclusão libera o imóvel sem destruir versões e anexos.
ALTER TABLE contratos_base
 ADD COLUMN excluido_em TIMESTAMPTZ,
 ADD COLUMN excluido_por UUID REFERENCES usuarios(id);

-- Duplicidades anteriores devem ser revisadas, nunca apagadas automaticamente.
CREATE UNIQUE INDEX contratos_base_imovel_ativo
 ON contratos_base(imovel_id) WHERE excluido_em IS NULL;
