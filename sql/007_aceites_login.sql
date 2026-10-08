-- Histórico de aceite: somente autenticações válidas e documentos configurados.
CREATE TABLE usuario_aceites (
  usuario_id UUID NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  versao CHAR(64) NOT NULL,
  termos_url TEXT NOT NULL,
  privacidade_url TEXT NOT NULL,
  aceito_em TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (usuario_id, versao)
);
