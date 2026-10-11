ALTER TABLE contatos ADD COLUMN nacionalidade TEXT, ADD COLUMN estado_civil TEXT, ADD COLUMN profissao TEXT, ADD COLUMN endereco_completo TEXT;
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
CREATE TABLE contrato_configuracao(id INTEGER PRIMARY KEY CHECK(id=1),dados JSONB NOT NULL,versao INTEGER NOT NULL DEFAULT 1,atualizado_por UUID REFERENCES usuarios(id),atualizado_em TIMESTAMPTZ NOT NULL DEFAULT now());
INSERT INTO contrato_configuracao(id,dados) VALUES(1,'{"indice_reajuste":"IGP-M","prazo_meses":12,"multa_atraso":"","juros_mensal":"","multa_rescisao":"","clausula_fiador":"A garantia desta locação é a fiança prestada pelas pessoas qualificadas como fiadoras neste instrumento. Condições da garantia: {garantia_descricao}.","clausula_seguro":"A garantia desta locação é o seguro-fiança identificado a seguir: {garantia_descricao}. As condições específicas devem corresponder à apólice informada.","clausula_caucao":"A garantia desta locação é a caução no valor de {garantia_valor}. Condições de constituição e restituição: {garantia_descricao}."}'::jsonb);
