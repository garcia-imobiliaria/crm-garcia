ALTER TABLE usuarios DROP CONSTRAINT usuarios_perfil_check;
ALTER TABLE usuarios ADD CONSTRAINT usuarios_perfil_check CHECK (perfil IN ('administrador','gerente','corretor','marketing','financeiro'));
ALTER TABLE imoveis ADD COLUMN visivel_corretores BOOLEAN NOT NULL DEFAULT FALSE;
CREATE TABLE solicitacoes_edicao (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 imovel_id UUID REFERENCES imoveis(id) ON DELETE SET NULL,
 titulo_imovel TEXT NOT NULL,
 solicitado_por UUID NOT NULL REFERENCES usuarios(id),
 alteracoes JSONB NOT NULL,
 base JSONB NOT NULL,
 status TEXT NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente','aprovada','negada')),
 criado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
 revisado_por UUID REFERENCES usuarios(id),
 revisado_em TIMESTAMPTZ
);
CREATE UNIQUE INDEX edicao_pendente_usuario ON solicitacoes_edicao(imovel_id,solicitado_por) WHERE status='pendente';
CREATE INDEX edicao_status_data ON solicitacoes_edicao(status,criado_em DESC);
