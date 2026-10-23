-- Preserve old attachments as contracts and retain every version of each document category.
ALTER TABLE contrato_arquivos ADD COLUMN categoria TEXT NOT NULL DEFAULT 'contrato'
 CHECK (categoria IN ('contrato','administracao','vistoria_entrada','vistoria_saida'));
CREATE INDEX contrato_arquivos_categoria ON contrato_arquivos(contrato_id,categoria,criado_em DESC,id DESC);
