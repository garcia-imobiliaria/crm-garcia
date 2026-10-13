-- Cadastro completo: sexo, telefones com DDI, endereço, dados bancários, privacidade e vínculos pessoais.
ALTER TABLE contatos ADD COLUMN sexo TEXT CHECK(sexo IN ('masculino','feminino','outro','nao_informado')), ADD COLUMN telefones JSONB NOT NULL DEFAULT '[]', ADD COLUMN endereco JSONB NOT NULL DEFAULT '{}', ADD COLUMN dados_bancarios JSONB NOT NULL DEFAULT '{}', ADD COLUMN privado BOOLEAN NOT NULL DEFAULT true, ADD COLUMN acesso_usuarios UUID[] NOT NULL DEFAULT '{}', ADD COLUMN bloqueados UUID[] NOT NULL DEFAULT '{}';
CREATE TABLE contato_relacoes(id UUID PRIMARY KEY DEFAULT gen_random_uuid(), origem UUID NOT NULL REFERENCES contatos(id) ON DELETE CASCADE, destino UUID NOT NULL REFERENCES contatos(id) ON DELETE CASCADE, tipo TEXT NOT NULL, CHECK(origem<>destino));
CREATE UNIQUE INDEX contato_relacoes_par ON contato_relacoes(LEAST(origem,destino),GREATEST(origem,destino),tipo);
-- Telefones adicionais também são reservados em `contato_chaves`, como o telefone principal.
CREATE FUNCTION reservar_telefones_contato() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE numero TEXT; chave TEXT; titular UUID;
BEGIN
 DELETE FROM contato_chaves WHERE contato_id=NEW.id AND tipo='telefone' AND valor IS DISTINCT FROM contato_chave('telefone',NEW.telefone);
 FOR numero IN SELECT value->>'numero' FROM jsonb_array_elements(NEW.telefones) LOOP
  chave:=contato_chave('telefone',numero);
  IF chave IS NULL THEN CONTINUE; END IF;
  IF EXISTS(SELECT 1 FROM contatos c WHERE c.id<>NEW.id AND contato_chave('telefone',c.telefone)=chave) THEN RAISE EXCEPTION 'Telefone duplicado' USING ERRCODE='23505',CONSTRAINT='contatos_duplicado_telefone'; END IF;
  INSERT INTO contato_chaves(tipo,valor,contato_id) VALUES('telefone',chave,NEW.id) ON CONFLICT(tipo,valor) DO UPDATE SET contato_id=contato_chaves.contato_id RETURNING contato_id INTO titular;
  IF titular<>NEW.id THEN RAISE EXCEPTION 'Telefone duplicado' USING ERRCODE='23505',CONSTRAINT='contatos_duplicado_telefone'; END IF;
 END LOOP;
 RETURN NEW;
END $$;
CREATE TRIGGER zz_telefones_contato AFTER INSERT OR UPDATE OF telefone,telefones ON contatos FOR EACH ROW EXECUTE FUNCTION reservar_telefones_contato();

-- Preserva o acesso dos corretores que já possuíam vínculos antes da migração.
UPDATE contatos c SET acesso_usuarios=ARRAY(SELECT u.id FROM usuarios u WHERE u.perfil='corretor' AND (EXISTS(SELECT 1 FROM imovel_proprietarios ip JOIN imoveis i ON i.id=ip.imovel_id WHERE ip.contato_id=c.id AND i.criado_por=u.id) OR EXISTS(SELECT 1 FROM contato_imoveis ci JOIN imoveis i ON i.id=ci.imovel_id WHERE ci.contato_id=c.id AND i.criado_por=u.id) OR EXISTS(SELECT 1 FROM imoveis i WHERE i.criado_por=u.id AND (i.dados_complementares->>'captador_contato_id'=c.id::text OR i.dados_complementares->'corretores' ? c.id::text))));
