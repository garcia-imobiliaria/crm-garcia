-- Qualificação usada nos contratos e um único cônjuge por contato.
ALTER TABLE contatos ADD COLUMN nacionalidade TEXT, ADD COLUMN estado_civil TEXT, ADD COLUMN profissao TEXT, ADD COLUMN orgao_expedidor TEXT;

-- Espelho dos vínculos de cônjuge com uma linha por pessoa: a chave primária impede o segundo
-- cônjuge, inclusive em gravações simultâneas. Remover o vínculo remove as duas linhas.
CREATE TABLE contato_conjuges (
 contato_id UUID PRIMARY KEY REFERENCES contatos(id) ON DELETE CASCADE,
 parceiro_id UUID NOT NULL REFERENCES contatos(id) ON DELETE CASCADE,
 relacao_id UUID NOT NULL REFERENCES contato_relacoes(id) ON DELETE CASCADE,
 CHECK(contato_id<>parceiro_id)
);
-- Interrompe a migração caso existam vínculos conflitantes; nunca remove dados existentes.
INSERT INTO contato_conjuges SELECT origem,destino,id FROM contato_relacoes WHERE tipo='conjuge' UNION ALL SELECT destino,origem,id FROM contato_relacoes WHERE tipo='conjuge';
CREATE FUNCTION reservar_conjuge() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='UPDATE' THEN DELETE FROM contato_conjuges WHERE relacao_id=NEW.id; END IF;
 IF NEW.tipo='conjuge' THEN
  INSERT INTO contato_conjuges(contato_id,parceiro_id,relacao_id) VALUES(LEAST(NEW.origem,NEW.destino),GREATEST(NEW.origem,NEW.destino),NEW.id),(GREATEST(NEW.origem,NEW.destino),LEAST(NEW.origem,NEW.destino),NEW.id);
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER contato_conjuge_unico AFTER INSERT OR UPDATE ON contato_relacoes FOR EACH ROW EXECUTE FUNCTION reservar_conjuge();
