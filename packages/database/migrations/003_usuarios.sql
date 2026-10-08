-- Migração 003 — Usuários e Perfis de Acesso

CREATE TABLE usuarios (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    nome          VARCHAR(150) NOT NULL,
    email         VARCHAR(150) UNIQUE NOT NULL,
    senha_hash    TEXT NOT NULL,          -- nunca guardamos a senha em texto puro
    perfil        VARCHAR(20) NOT NULL DEFAULT 'corretor'
                  CHECK (perfil IN ('administrador', 'corretor', 'gerente', 'financeiro')),
    ativo         BOOLEAN NOT NULL DEFAULT TRUE,
    criado_em     TIMESTAMPTZ NOT NULL DEFAULT now(),
    atualizado_em TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_usuarios_atualizado_em
    BEFORE UPDATE ON usuarios
    FOR EACH ROW
    EXECUTE FUNCTION fn_atualiza_timestamp();
