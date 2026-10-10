CREATE TABLE contato_documentos (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 contato_id UUID NOT NULL REFERENCES contatos(id) ON DELETE CASCADE,
 nome VARCHAR(160) NOT NULL,
 tipo TEXT NOT NULL CHECK(tipo IN ('identidade','residencia','renda','outros')),
 mime TEXT NOT NULL CHECK(mime IN ('application/pdf','image/jpeg','image/png','image/webp')),
 conteudo BYTEA NOT NULL CHECK(octet_length(conteudo) BETWEEN 1 AND 10485760),
 finalidade VARCHAR(500) NOT NULL,
 base_legal TEXT NOT NULL CHECK(base_legal IN ('procedimentos_contratuais','obrigacao_legal','exercicio_direitos','consentimento')),
 justificativa VARCHAR(1000) NOT NULL,
 revisar_em DATE NOT NULL,
 criado_por UUID NOT NULL REFERENCES usuarios(id),
 criado_em TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX contato_documentos_contato ON contato_documentos(contato_id,criado_em);
