-- Foto do contato (JPEG, PNG ou WebP até 2 MB), lida só por quem acessa o contato.
CREATE TABLE contato_fotos(contato_id UUID PRIMARY KEY REFERENCES contatos(id) ON DELETE CASCADE,mime TEXT NOT NULL CHECK(mime IN ('image/jpeg','image/png','image/webp')),conteudo BYTEA NOT NULL CHECK(octet_length(conteudo) BETWEEN 1 AND 2097152),atualizado_em TIMESTAMPTZ NOT NULL DEFAULT now());
