CREATE TABLE imoveis_proprios_config (
 id INTEGER PRIMARY KEY CHECK(id=1),
 versao INTEGER NOT NULL DEFAULT 1,
 regras JSONB NOT NULL DEFAULT '[]'::jsonb,
 atualizado_por UUID REFERENCES usuarios(id),
 atualizado_em TIMESTAMPTZ NOT NULL DEFAULT now()
);
INSERT INTO imoveis_proprios_config(id) VALUES(1);
