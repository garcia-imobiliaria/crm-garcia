ALTER TABLE imoveis ADD COLUMN numero_apartamento VARCHAR(20), ADD COLUMN andar SMALLINT CHECK (andar >= 0), ADD COLUMN exclusividade_captacao BOOLEAN NOT NULL DEFAULT FALSE, ADD COLUMN exclusividade_venda BOOLEAN NOT NULL DEFAULT FALSE, ADD COLUMN publicar_portais BOOLEAN NOT NULL DEFAULT FALSE;
CREATE TABLE imovel_historico (
 id BIGSERIAL PRIMARY KEY, imovel_id UUID NOT NULL REFERENCES imoveis(id) ON DELETE CASCADE,
 campos TEXT[] NOT NULL, criado_em TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX ON imovel_historico (imovel_id, criado_em DESC);
CREATE FUNCTION registrar_alteracao_imovel() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE alterados TEXT[];
BEGIN
 SELECT array_agg(n.key ORDER BY n.key) INTO alterados FROM jsonb_each(to_jsonb(NEW)) n
 WHERE n.key <> 'atualizado_em' AND n.value IS DISTINCT FROM to_jsonb(OLD)->n.key;
 IF cardinality(alterados) > 0 THEN INSERT INTO imovel_historico(imovel_id,campos) VALUES(NEW.id,alterados); END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER imovel_historico_update AFTER UPDATE ON imoveis FOR EACH ROW EXECUTE FUNCTION registrar_alteracao_imovel();
