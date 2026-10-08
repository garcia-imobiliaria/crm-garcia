ALTER TABLE contatos ADD COLUMN cpf VARCHAR(20), ADD COLUMN cnpj VARCHAR(20), ADD COLUMN rg VARCHAR(30), ADD COLUMN papeis TEXT[] NOT NULL DEFAULT '{}';
CREATE FUNCTION contato_chave(campo TEXT, valor TEXT) RETURNS TEXT LANGUAGE plpgsql IMMUTABLE AS $$
DECLARE v TEXT;
BEGIN
 IF campo='email' THEN RETURN nullif(lower(trim(valor)),''); END IF;
 v:=regexp_replace(upper(coalesce(valor,'')),CASE WHEN campo IN ('rg','cnpj') THEN '[^A-Z0-9]' ELSE '[^0-9]' END,'','g');
 IF campo='telefone' THEN
  IF v LIKE '0055%' THEN v:=substring(v from 3); END IF;
  IF length(v) IN (12,13) AND v LIKE '55%' THEN v:=substring(v from 3); END IF;
 END IF;
 RETURN nullif(v,'');
END $$;
-- Reserva única também protege inserções simultâneas. Duplicidades legadas
-- permanecem no cadastro para revisão, sem fusão nem exclusão automática.
CREATE TABLE contato_chaves(tipo TEXT NOT NULL, valor TEXT NOT NULL, contato_id UUID NOT NULL REFERENCES contatos(id) ON DELETE CASCADE, PRIMARY KEY(tipo,valor));
INSERT INTO contato_chaves(tipo,valor,contato_id)
SELECT DISTINCT ON (tipo,valor) tipo,valor,id FROM (SELECT c.id,k.tipo,contato_chave(k.tipo,to_jsonb(c)->>k.tipo) valor FROM contatos c CROSS JOIN (VALUES ('telefone'),('email'),('cpf'),('cnpj'),('rg')) k(tipo)) s WHERE valor IS NOT NULL ORDER BY tipo,valor,id;
CREATE FUNCTION proteger_identidade_contato() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE campo TEXT; novo TEXT; anterior TEXT; titular UUID;
BEGIN
 FOREACH campo IN ARRAY ARRAY['telefone','email','cpf','cnpj','rg'] LOOP
  novo:=contato_chave(campo,to_jsonb(NEW)->>campo);
  anterior:=CASE WHEN TG_OP='UPDATE' THEN contato_chave(campo,to_jsonb(OLD)->>campo) ELSE NULL END;
  IF novo IS NOT DISTINCT FROM anterior THEN CONTINUE; END IF;
  IF novo IS NOT NULL THEN
   IF EXISTS(SELECT 1 FROM contatos c WHERE c.id<>NEW.id AND contato_chave(campo,to_jsonb(c)->>campo)=novo) THEN
    RAISE EXCEPTION 'Identificador já cadastrado' USING ERRCODE='23505',CONSTRAINT='contatos_duplicado_'||campo;
   END IF;
   INSERT INTO contato_chaves(tipo,valor,contato_id) VALUES(campo,novo,NEW.id)
   ON CONFLICT(tipo,valor) DO UPDATE SET contato_id=contato_chaves.contato_id RETURNING contato_id INTO titular;
   IF titular<>NEW.id THEN RAISE EXCEPTION 'Identificador já cadastrado' USING ERRCODE='23505',CONSTRAINT='contatos_duplicado_'||campo; END IF;
  END IF;
  IF anterior IS NOT NULL THEN DELETE FROM contato_chaves WHERE tipo=campo AND valor=anterior AND contato_id=NEW.id; END IF;
 END LOOP;
 RETURN NEW;
END $$;
-- AFTER: a reserva tem FK para o contato, inclusive no primeiro INSERT.
CREATE TRIGGER contatos_identidade AFTER INSERT OR UPDATE ON contatos FOR EACH ROW EXECUTE FUNCTION proteger_identidade_contato();
CREATE TABLE contato_historico(id BIGSERIAL PRIMARY KEY,contato_id UUID NOT NULL REFERENCES contatos(id) ON DELETE CASCADE,campos TEXT[] NOT NULL DEFAULT '{}',texto VARCHAR(2000),criado_por UUID REFERENCES usuarios(id),criado_em TIMESTAMPTZ NOT NULL DEFAULT now());
CREATE FUNCTION historico_contato() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE alterados TEXT[];
BEGIN
 IF TG_OP='INSERT' THEN alterados:=ARRAY['cadastro']; ELSE
  SELECT array_agg(n.key ORDER BY n.key) INTO alterados FROM jsonb_each(to_jsonb(NEW)) n WHERE n.key NOT IN ('atualizado_em') AND n.value IS DISTINCT FROM to_jsonb(OLD)->n.key;
 END IF;
 IF cardinality(alterados)>0 THEN INSERT INTO contato_historico(contato_id,campos) VALUES(NEW.id,alterados); END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER contatos_historico AFTER INSERT OR UPDATE ON contatos FOR EACH ROW EXECUTE FUNCTION historico_contato();
CREATE TABLE contato_imoveis(contato_id UUID NOT NULL REFERENCES contatos(id) ON DELETE CASCADE,imovel_id UUID NOT NULL REFERENCES imoveis(id) ON DELETE CASCADE,papel TEXT NOT NULL CHECK(papel IN ('inquilino','fiador','interessado','comprador')),PRIMARY KEY(contato_id,imovel_id,papel));
CREATE INDEX ON contato_historico(contato_id,criado_em DESC);
ALTER TABLE arquivo_eventos ADD COLUMN reaberto_imovel_id UUID REFERENCES imoveis(id) ON DELETE SET NULL, ADD COLUMN reaberto_em TIMESTAMPTZ;
CREATE FUNCTION proteger_snapshot_arquivo() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.dados IS DISTINCT FROM OLD.dados OR NEW.data_evento IS DISTINCT FROM OLD.data_evento OR NEW.origem IS DISTINCT FROM OLD.origem OR NEW.comissao IS DISTINCT FROM OLD.comissao THEN
  RAISE EXCEPTION 'Registro histórico bloqueado; reabra o cadastro do imóvel' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER arquivo_imutavel BEFORE UPDATE ON arquivo_eventos FOR EACH ROW EXECUTE FUNCTION proteger_snapshot_arquivo();
