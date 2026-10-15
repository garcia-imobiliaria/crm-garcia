-- Documentos de contatos são excluídos após 45 dias contínuos sem vínculo com imóvel.
-- `sem_vinculo_desde` marca o início do prazo; um vínculo atual o suspende (NULL).
-- Proprietários vivem só em `imovel_proprietarios` (014_fonte_unica_imovel.sql).
ALTER TABLE contato_documentos ADD COLUMN sem_vinculo_desde TIMESTAMPTZ;
CREATE FUNCTION contato_tem_vinculo(cid UUID) RETURNS BOOLEAN LANGUAGE sql STABLE AS $$
 SELECT EXISTS(SELECT 1 FROM contato_imoveis WHERE contato_id=cid)
 OR EXISTS(SELECT 1 FROM imovel_proprietarios WHERE contato_id=cid)
 OR EXISTS(SELECT 1 FROM imoveis WHERE dados_complementares->>'captador_contato_id'=cid::text OR dados_complementares->'corretores' ? cid::text)
$$;
-- Não retroage a exclusão dos documentos existentes.
UPDATE contato_documentos SET sem_vinculo_desde=CASE WHEN contato_tem_vinculo(contato_id) THEN NULL ELSE now() END;
CREATE FUNCTION sincronizar_retencao_contatos() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 UPDATE contato_documentos SET sem_vinculo_desde=NULL WHERE sem_vinculo_desde IS NOT NULL AND contato_tem_vinculo(contato_id);
 UPDATE contato_documentos SET sem_vinculo_desde=now() WHERE sem_vinculo_desde IS NULL AND NOT contato_tem_vinculo(contato_id);
 RETURN NULL;
END $$;
CREATE TRIGGER retencao_vinculos AFTER INSERT OR UPDATE OR DELETE ON contato_imoveis FOR EACH STATEMENT EXECUTE FUNCTION sincronizar_retencao_contatos();
CREATE TRIGGER retencao_proprietarios AFTER INSERT OR UPDATE OR DELETE ON imovel_proprietarios FOR EACH STATEMENT EXECUTE FUNCTION sincronizar_retencao_contatos();
CREATE TRIGGER retencao_imoveis AFTER INSERT OR UPDATE OR DELETE ON imoveis FOR EACH STATEMENT EXECUTE FUNCTION sincronizar_retencao_contatos();
CREATE FUNCTION iniciar_retencao_documento() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 NEW.sem_vinculo_desde:=CASE WHEN contato_tem_vinculo(NEW.contato_id) THEN NULL ELSE now() END;
 RETURN NEW;
END $$;
CREATE TRIGGER retencao_novo_documento BEFORE INSERT ON contato_documentos FOR EACH ROW EXECUTE FUNCTION iniciar_retencao_documento();
CREATE INDEX contato_documentos_retencao ON contato_documentos(sem_vinculo_desde) WHERE sem_vinculo_desde IS NOT NULL;
