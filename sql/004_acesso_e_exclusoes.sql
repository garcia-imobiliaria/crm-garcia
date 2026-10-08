-- Migração aditiva: preserva imóveis, fotos, contatos e usuários existentes.
-- Aborta em caso de e-mails equivalentes; não escolhe nem mescla contas.
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM usuarios GROUP BY lower(trim(email)) HAVING count(*) > 1) THEN
    RAISE EXCEPTION 'Há usuários com e-mails equivalentes. Resolva as duplicidades antes da migração 004.';
  END IF;
END $$;
CREATE UNIQUE INDEX idx_usuarios_email_normalizado ON usuarios (lower(trim(email)));

CREATE TABLE solicitacoes_exclusao (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    imovel_id UUID REFERENCES imoveis(id) ON DELETE SET NULL,
    codigo_referencia VARCHAR(20),
    titulo_imovel VARCHAR(200) NOT NULL,
    solicitado_por UUID NOT NULL REFERENCES usuarios(id),
    motivo TEXT,
    status VARCHAR(20) NOT NULL DEFAULT 'pendente'
      CHECK (status IN ('pendente', 'aprovada', 'negada')),
    revisado_por UUID REFERENCES usuarios(id),
    revisado_em TIMESTAMPTZ,
    criado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK ((status = 'pendente' AND revisado_por IS NULL AND revisado_em IS NULL)
        OR (status <> 'pendente' AND revisado_por IS NOT NULL AND revisado_em IS NOT NULL))
);
CREATE UNIQUE INDEX idx_exclusao_pendente ON solicitacoes_exclusao (imovel_id) WHERE status = 'pendente';
CREATE INDEX idx_exclusao_status ON solicitacoes_exclusao (status, criado_em);
