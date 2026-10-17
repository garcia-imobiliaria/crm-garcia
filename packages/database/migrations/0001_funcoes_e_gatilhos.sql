-- Funções e gatilhos que o esquema do Drizzle não descreve: histórico, imutabilidade do Arquivo,
-- retenção de documentos, cônjuge único e chaves de identidade dos contatos. Copiados do banco
-- migrado com as migrações SQL anteriores (até 020_contratos.sql).
CREATE EXTENSION IF NOT EXISTS pgcrypto;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.contato_chave(campo text, valor text)
 RETURNS text
 LANGUAGE plpgsql
 IMMUTABLE
AS $function$
DECLARE v TEXT;
BEGIN
 IF campo='email' THEN RETURN nullif(lower(trim(valor)),''); END IF;
 v:=regexp_replace(upper(coalesce(valor,'')),CASE WHEN campo IN ('rg','cnpj') THEN '[^A-Z0-9]' ELSE '[^0-9]' END,'','g');
 IF campo='telefone' THEN
  IF v LIKE '0055%' THEN v:=substring(v from 3); END IF;
  IF length(v) IN (12,13) AND v LIKE '55%' THEN v:=substring(v from 3); END IF;
 END IF;
 RETURN nullif(v,'');
END $function$
;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.contato_tem_vinculo(cid uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE
AS $function$
 SELECT EXISTS(SELECT 1 FROM contato_imoveis WHERE contato_id=cid)
 OR EXISTS(SELECT 1 FROM imovel_proprietarios WHERE contato_id=cid)
 OR EXISTS(SELECT 1 FROM imoveis WHERE dados_complementares->>'captador_contato_id'=cid::text OR dados_complementares->'corretores' ? cid::text)
$function$
;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.fn_atualiza_timestamp()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
BEGIN
    NEW.atualizado_em = now();
    RETURN NEW;
END;
$function$
;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.historico_contato()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
DECLARE alterados TEXT[];
BEGIN
 IF TG_OP='INSERT' THEN alterados:=ARRAY['cadastro']; ELSE
  SELECT array_agg(n.key ORDER BY n.key) INTO alterados FROM jsonb_each(to_jsonb(NEW)) n WHERE n.key NOT IN ('atualizado_em') AND n.value IS DISTINCT FROM to_jsonb(OLD)->n.key;
 END IF;
 IF cardinality(alterados)>0 THEN INSERT INTO contato_historico(contato_id,campos) VALUES(NEW.id,alterados); END IF;
 RETURN NEW;
END $function$
;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.iniciar_retencao_documento()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
BEGIN
 NEW.sem_vinculo_desde:=CASE WHEN contato_tem_vinculo(NEW.contato_id) THEN NULL ELSE now() END;
 RETURN NEW;
END $function$
;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.proteger_identidade_contato()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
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
END $function$
;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.proteger_snapshot_arquivo()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
BEGIN
 IF NEW.dados IS DISTINCT FROM OLD.dados OR NEW.data_evento IS DISTINCT FROM OLD.data_evento OR NEW.origem IS DISTINCT FROM OLD.origem OR NEW.comissao IS DISTINCT FROM OLD.comissao THEN
  RAISE EXCEPTION 'Registro histórico bloqueado; reabra o cadastro do imóvel' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END $function$
;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.registrar_alteracao_imovel()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
DECLARE alterados TEXT[];
BEGIN
 SELECT array_agg(n.key ORDER BY n.key) INTO alterados FROM jsonb_each(to_jsonb(NEW)) n
 WHERE n.key <> 'atualizado_em' AND n.value IS DISTINCT FROM to_jsonb(OLD)->n.key;
 IF cardinality(alterados) > 0 THEN INSERT INTO imovel_historico(imovel_id,campos) VALUES(NEW.id,alterados); END IF;
 RETURN NEW;
END $function$
;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.reservar_conjuge()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
BEGIN
 IF TG_OP='UPDATE' THEN DELETE FROM contato_conjuges WHERE relacao_id=NEW.id; END IF;
 IF NEW.tipo='conjuge' THEN
  INSERT INTO contato_conjuges(contato_id,parceiro_id,relacao_id) VALUES(LEAST(NEW.origem,NEW.destino),GREATEST(NEW.origem,NEW.destino),NEW.id),(GREATEST(NEW.origem,NEW.destino),LEAST(NEW.origem,NEW.destino),NEW.id);
 END IF;
 RETURN NEW;
END $function$
;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.reservar_telefones_contato()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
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
END $function$
;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.sincronizar_retencao_contatos()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
BEGIN
 UPDATE contato_documentos SET sem_vinculo_desde=NULL WHERE sem_vinculo_desde IS NOT NULL AND contato_tem_vinculo(contato_id);
 UPDATE contato_documentos SET sem_vinculo_desde=now() WHERE sem_vinculo_desde IS NULL AND NOT contato_tem_vinculo(contato_id);
 RETURN NULL;
END $function$

;
--> statement-breakpoint
CREATE TRIGGER arquivo_imutavel BEFORE UPDATE ON public.arquivo_eventos FOR EACH ROW EXECUTE FUNCTION proteger_snapshot_arquivo();
--> statement-breakpoint
CREATE TRIGGER retencao_novo_documento BEFORE INSERT ON public.contato_documentos FOR EACH ROW EXECUTE FUNCTION iniciar_retencao_documento();
--> statement-breakpoint
CREATE TRIGGER retencao_vinculos AFTER INSERT OR DELETE OR UPDATE ON public.contato_imoveis FOR EACH STATEMENT EXECUTE FUNCTION sincronizar_retencao_contatos();
--> statement-breakpoint
CREATE TRIGGER contato_conjuge_unico AFTER INSERT OR UPDATE ON public.contato_relacoes FOR EACH ROW EXECUTE FUNCTION reservar_conjuge();
--> statement-breakpoint
CREATE TRIGGER contatos_historico AFTER INSERT OR UPDATE ON public.contatos FOR EACH ROW EXECUTE FUNCTION historico_contato();
--> statement-breakpoint
CREATE TRIGGER contatos_identidade AFTER INSERT OR UPDATE ON public.contatos FOR EACH ROW EXECUTE FUNCTION proteger_identidade_contato();
--> statement-breakpoint
CREATE TRIGGER trg_contatos_atualizado_em BEFORE UPDATE ON public.contatos FOR EACH ROW EXECUTE FUNCTION fn_atualiza_timestamp();
--> statement-breakpoint
CREATE TRIGGER zz_telefones_contato AFTER INSERT OR UPDATE OF telefone, telefones ON public.contatos FOR EACH ROW EXECUTE FUNCTION reservar_telefones_contato();
--> statement-breakpoint
CREATE TRIGGER imovel_historico_update AFTER UPDATE ON public.imoveis FOR EACH ROW EXECUTE FUNCTION registrar_alteracao_imovel();
--> statement-breakpoint
CREATE TRIGGER retencao_imoveis AFTER INSERT OR DELETE OR UPDATE ON public.imoveis FOR EACH STATEMENT EXECUTE FUNCTION sincronizar_retencao_contatos();
--> statement-breakpoint
CREATE TRIGGER trg_imoveis_atualizado_em BEFORE UPDATE ON public.imoveis FOR EACH ROW EXECUTE FUNCTION fn_atualiza_timestamp();
--> statement-breakpoint
CREATE TRIGGER retencao_proprietarios AFTER INSERT OR DELETE OR UPDATE ON public.imovel_proprietarios FOR EACH STATEMENT EXECUTE FUNCTION sincronizar_retencao_contatos();
--> statement-breakpoint
CREATE TRIGGER trg_usuarios_atualizado_em BEFORE UPDATE ON public.usuarios FOR EACH ROW EXECUTE FUNCTION fn_atualiza_timestamp()
;
