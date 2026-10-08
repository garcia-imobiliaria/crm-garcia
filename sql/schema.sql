-- ============================================================
-- CRM IMOBILIÁRIO — MÓDULO 1: CATALOGAÇÃO DE IMÓVEIS
-- Banco: PostgreSQL 14+
-- ============================================================

-- Necessário para gerar UUID nativamente
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ------------------------------------------------------------
-- TABELA PRINCIPAL: imoveis
-- ------------------------------------------------------------
CREATE TABLE imoveis (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    codigo_referencia   VARCHAR(20) UNIQUE,              -- ex: "IMV-0001" (gerado pela aplicação)

    -- Dados básicos
    titulo              VARCHAR(200) NOT NULL,
    descricao           TEXT,
    tipo_imovel         VARCHAR(50)  NOT NULL,            -- apartamento, casa, terreno, sala_comercial, galpao, rural...
    finalidade          VARCHAR(20)  NOT NULL
                         CHECK (finalidade IN ('venda', 'aluguel', 'venda_aluguel')),
    status              VARCHAR(20)  NOT NULL DEFAULT 'disponivel'
                         CHECK (status IN ('disponivel', 'reservado', 'alugado', 'vendido', 'inativo')),

    -- Endereço
    cep                 VARCHAR(9),
    logradouro          VARCHAR(200),
    numero              VARCHAR(20),
    complemento         VARCHAR(100),
    bairro              VARCHAR(100),
    cidade              VARCHAR(100),
    estado              CHAR(2),
    latitude            NUMERIC(10, 7),
    longitude           NUMERIC(10, 7),

    -- Valores
    valor_venda         NUMERIC(14, 2),
    valor_aluguel        NUMERIC(14, 2),
    valor_condominio     NUMERIC(14, 2),
    valor_iptu           NUMERIC(14, 2),

    -- Características físicas
    area_util           NUMERIC(10, 2),
    area_total          NUMERIC(10, 2),
    quartos             SMALLINT DEFAULT 0,
    suites              SMALLINT DEFAULT 0,
    banheiros           SMALLINT DEFAULT 0,
    vagas_garagem       SMALLINT DEFAULT 0,
    mobiliado           BOOLEAN DEFAULT FALSE,
    aceita_pet          BOOLEAN DEFAULT FALSE,
    ano_construcao      SMALLINT,

    -- Controle de publicação (usado no Módulo 2 - integração com o site)
    publicado_site      BOOLEAN DEFAULT FALSE,
    destaque            BOOLEAN DEFAULT FALSE,
    slug                VARCHAR(220) UNIQUE,              -- usado na URL do site: /imovel/apto-3-quartos-bessa

    -- Metadados / auditoria
    criado_por          UUID,                             -- FK futura para tabela de usuários/corretores
    criado_em           TIMESTAMPTZ NOT NULL DEFAULT now(),
    atualizado_em       TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMENT ON TABLE imoveis IS 'Cadastro central de imóveis do CRM';

-- ------------------------------------------------------------
-- TABELA: imovel_fotos
-- Um imóvel tem N fotos, com ordenação e indicação da foto capa.
-- URLs apontam para armazenamento externo (S3 / Cloudflare R2 / etc.)
-- ------------------------------------------------------------
CREATE TABLE imovel_fotos (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    imovel_id    UUID NOT NULL REFERENCES imoveis(id) ON DELETE CASCADE,
    url          TEXT NOT NULL,
    ordem        SMALLINT NOT NULL DEFAULT 0,
    is_capa      BOOLEAN NOT NULL DEFAULT FALSE,
    criado_em    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Garante que só exista 1 foto marcada como capa por imóvel
CREATE UNIQUE INDEX idx_imovel_uma_capa
    ON imovel_fotos (imovel_id)
    WHERE is_capa = TRUE;

-- ------------------------------------------------------------
-- ÍNDICES para os filtros mais comuns do dia a dia (buscas do site e do CRM)
-- ------------------------------------------------------------
CREATE INDEX idx_imoveis_cidade_bairro   ON imoveis (cidade, bairro);
CREATE INDEX idx_imoveis_finalidade      ON imoveis (finalidade);
CREATE INDEX idx_imoveis_status          ON imoveis (status);
CREATE INDEX idx_imoveis_tipo            ON imoveis (tipo_imovel);
CREATE INDEX idx_imoveis_publicado_site  ON imoveis (publicado_site) WHERE publicado_site = TRUE;
CREATE INDEX idx_imoveis_valores         ON imoveis (valor_venda, valor_aluguel);

-- ------------------------------------------------------------
-- TRIGGER: atualiza "atualizado_em" automaticamente a cada UPDATE
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION fn_atualiza_timestamp()
RETURNS TRIGGER AS $$
BEGIN
    NEW.atualizado_em = now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_imoveis_atualizado_em
    BEFORE UPDATE ON imoveis
    FOR EACH ROW
    EXECUTE FUNCTION fn_atualiza_timestamp();
