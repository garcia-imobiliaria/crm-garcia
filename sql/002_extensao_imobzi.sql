-- ============================================================
-- MIGRAÇÃO 002 — Extensão para integração com Imobzi
-- Rode isto DEPOIS do schema.sql original, no mesmo banco crm_imobiliario
-- ============================================================

-- ------------------------------------------------------------
-- 1) Novas colunas na tabela imoveis
-- ------------------------------------------------------------
ALTER TABLE imoveis
    ADD COLUMN imobzi_id              VARCHAR(50) UNIQUE, -- "número de rastreio" do imóvel lá no Imobzi
    ADD COLUMN ativo                  BOOLEAN DEFAULT TRUE,
    ADD COLUMN situacao               VARCHAR(30),   -- pronto, em_construcao, lancamento
    ADD COLUMN exclusividade          BOOLEAN DEFAULT FALSE,
    ADD COLUMN tem_placa              BOOLEAN DEFAULT FALSE,
    ADD COLUMN privado                BOOLEAN DEFAULT FALSE,
    ADD COLUMN codigo_alternativo     VARCHAR(50),
    ADD COLUMN quadra_bloco           VARCHAR(50),
    ADD COLUMN area_terreno           NUMERIC(10, 2),
    ADD COLUMN andares                SMALLINT,
    ADD COLUMN elevadores             SMALLINT,
    ADD COLUMN nome_condominio        VARCHAR(150),
    ADD COLUMN medida_frente          NUMERIC(10, 2),
    ADD COLUMN medida_fundo           NUMERIC(10, 2),
    ADD COLUMN medida_direita         NUMERIC(10, 2),
    ADD COLUMN medida_esquerda        NUMERIC(10, 2),
    ADD COLUMN medida_raio            NUMERIC(10, 2),
    ADD COLUMN unidade_medida_terreno VARCHAR(20),
    ADD COLUMN parcelas_iptu          SMALLINT,
    ADD COLUMN titulo_site            VARCHAR(200),
    ADD COLUMN meta_descricao_site    VARCHAR(300),
    ADD COLUMN mostrar_valor_site     BOOLEAN DEFAULT TRUE,
    ADD COLUMN link_anuncio_externo   TEXT;

CREATE INDEX idx_imoveis_imobzi_id ON imoveis (imobzi_id);

-- ------------------------------------------------------------
-- 2) Tabela de contatos (mini-módulo — hoje só serve para
--    guardar proprietários, mas cresce naturalmente no futuro
--    para leads, inquilinos, etc.)
-- ------------------------------------------------------------
CREATE TABLE contatos (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    imobzi_id     VARCHAR(50) UNIQUE,          -- rastreio do contato no Imobzi
    nome          VARCHAR(200) NOT NULL,
    tipo_pessoa   VARCHAR(20) DEFAULT 'fisica' CHECK (tipo_pessoa IN ('fisica', 'juridica')),
    telefone      VARCHAR(30),
    email         VARCHAR(150),
    criado_em     TIMESTAMPTZ NOT NULL DEFAULT now(),
    atualizado_em TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_contatos_atualizado_em
    BEFORE UPDATE ON contatos
    FOR EACH ROW
    EXECUTE FUNCTION fn_atualiza_timestamp();

-- ------------------------------------------------------------
-- 3) Tabela de ligação: quem é dono de qual imóvel (e qual %)
-- ------------------------------------------------------------
CREATE TABLE imovel_proprietarios (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    imovel_id   UUID NOT NULL REFERENCES imoveis(id) ON DELETE CASCADE,
    contato_id  UUID NOT NULL REFERENCES contatos(id) ON DELETE CASCADE,
    percentual  NUMERIC(5, 2) DEFAULT 100.00,   -- % de posse do imóvel
    criado_em   TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (imovel_id, contato_id)
);

-- ------------------------------------------------------------
-- 4) Tabela de mídias (vídeos, tours virtuais — além das fotos)
-- ------------------------------------------------------------
CREATE TABLE imovel_midias (
    id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    imovel_id  UUID NOT NULL REFERENCES imoveis(id) ON DELETE CASCADE,
    url        TEXT NOT NULL,
    tipo       VARCHAR(30) DEFAULT 'video',     -- video, tour_virtual
    ordem      SMALLINT DEFAULT 0,
    criado_em  TIMESTAMPTZ NOT NULL DEFAULT now()
);
