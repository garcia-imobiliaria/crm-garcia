-- Documentos dos contatos (RG/CNH, comprovantes), guardados no banco e fora das pastas públicas.
CREATE TABLE contato_documentos (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 contato_id UUID NOT NULL REFERENCES contatos(id) ON DELETE CASCADE,
 nome VARCHAR(160) NOT NULL,
 tipo TEXT NOT NULL CHECK(tipo IN ('identidade','residencia','renda','outros')),
 mime TEXT NOT NULL CHECK(mime IN ('application/pdf','image/jpeg','image/png','image/webp')),
 conteudo BYTEA NOT NULL CHECK(octet_length(conteudo) BETWEEN 1 AND 10485760),
 criado_por UUID NOT NULL REFERENCES usuarios(id),
 criado_em TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX contato_documentos_contato ON contato_documentos(contato_id,criado_em);
