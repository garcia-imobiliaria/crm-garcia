-- F-02a (D9): documentos de imóveis e de contatos, fotos de contatos e arquivos de contratos
-- passam do banco (BYTEA) para o armazenamento. Os bytes não são movidos: a cópia do Hermano é a
-- única fonte dos arquivos reais, então um banco com linhas nessas tabelas é recusado.
DO $$
DECLARE
 tabela text;
 tem_linhas boolean;
BEGIN
 FOREACH tabela IN ARRAY ARRAY['imovel_documentos', 'contato_documentos', 'contato_fotos', 'contrato_arquivos'] LOOP
  EXECUTE format('SELECT EXISTS (SELECT 1 FROM %I)', tabela) INTO tem_linhas;
  IF tem_linhas THEN
   RAISE EXCEPTION 'A tabela % guarda arquivos no banco, que não migram para o armazenamento. Recrie o banco (bun run db:migrate num banco vazio, depois bun run db:seed); os arquivos reais vêm da cópia do Hermano, importada depois.', tabela;
  END IF;
 END LOOP;
END $$;
