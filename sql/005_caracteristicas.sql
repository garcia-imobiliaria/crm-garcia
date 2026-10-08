-- Não infere condomínio pelo nome do edifício nem altera atributos importados.
ALTER TABLE imoveis ADD COLUMN em_condominio BOOLEAN;
COMMENT ON COLUMN imoveis.em_condominio IS 'NULL: não informado; TRUE: vínculo confirmado; FALSE: fora de condomínio';

CREATE TABLE caracteristicas (
    codigo VARCHAR(80) PRIMARY KEY,
    nome VARCHAR(120) NOT NULL,
    categoria VARCHAR(20) NOT NULL CHECK (categoria IN ('imovel', 'condominio', 'gerais')),
    grupo VARCHAR(60) NOT NULL,
    grupos_tipo TEXT[] NOT NULL DEFAULT '{}',
    ordem SMALLINT NOT NULL DEFAULT 0,
    ativo BOOLEAN NOT NULL DEFAULT TRUE
);
CREATE TABLE imovel_caracteristicas (
    imovel_id UUID NOT NULL REFERENCES imoveis(id) ON DELETE CASCADE,
    caracteristica_codigo VARCHAR(80) NOT NULL REFERENCES caracteristicas(codigo),
    PRIMARY KEY (imovel_id, caracteristica_codigo)
);
CREATE INDEX idx_caracteristica_imoveis ON imovel_caracteristicas (caracteristica_codigo, imovel_id);

INSERT INTO caracteristicas (codigo, nome, categoria, grupo, grupos_tipo, ordem) VALUES
('cozinha', 'Cozinha', 'imovel', 'Ambientes', '{residencial,comercial,rural}', 10),
('suite_master', 'Suíte master', 'imovel', 'Ambientes', '{residencial,rural}', 20),
('lavabo', 'Lavabo', 'imovel', 'Ambientes', '{residencial,comercial,rural}', 30),
('area_servico', 'Área de serviço', 'imovel', 'Ambientes', '{residencial,comercial,rural}', 40),
('escritorio', 'Escritório', 'imovel', 'Ambientes', '{residencial,comercial,rural}', 50),
('varanda_gourmet', 'Varanda gourmet privativa', 'imovel', 'Ambientes', '{residencial,comercial,rural}', 60),
('churrasqueira_privativa', 'Churrasqueira privativa', 'imovel', 'Estruturas privativas', '{}', 70),
('piscina_privativa', 'Piscina privativa', 'imovel', 'Estruturas privativas', '{}', 80),
('quadra_futebol_privativa', 'Quadra de futebol privativa', 'imovel', 'Estruturas privativas', '{}', 90),
('quadra_poliesportiva_privativa', 'Quadra poliesportiva privativa', 'imovel', 'Estruturas privativas', '{}', 100),
('sauna_privativa', 'Sauna privativa', 'imovel', 'Estruturas privativas', '{}', 110),
('jardim_privativo', 'Jardim privativo', 'imovel', 'Estruturas privativas', '{}', 120),
('churrasqueira_condominio', 'Churrasqueira do condomínio', 'condominio', 'Lazer compartilhado', '{}', 130),
('piscina_condominio', 'Piscina do condomínio', 'condominio', 'Lazer compartilhado', '{}', 140),
('quadra_futebol_condominio', 'Quadra de futebol do condomínio', 'condominio', 'Lazer compartilhado', '{}', 150),
('quadra_poliesportiva_condominio', 'Quadra poliesportiva do condomínio', 'condominio', 'Lazer compartilhado', '{}', 160),
('sauna_condominio', 'Sauna do condomínio', 'condominio', 'Lazer compartilhado', '{}', 170),
('salao_festas_condominio', 'Salão de festas do condomínio', 'condominio', 'Lazer compartilhado', '{}', 180),
('academia_condominio', 'Academia do condomínio', 'condominio', 'Lazer compartilhado', '{}', 190),
('playground_condominio', 'Playground do condomínio', 'condominio', 'Lazer compartilhado', '{}', 200),
('portaria_24h_condominio', 'Portaria 24 horas', 'condominio', 'Segurança e serviços', '{}', 210),
('vigilancia_condominio', 'Vigilância e monitoramento', 'condominio', 'Segurança e serviços', '{}', 220),
('energia_solar', 'Energia solar', 'gerais', 'Infraestrutura', '{}', 230),
('agua_individualizada', 'Água individualizada', 'gerais', 'Infraestrutura', '{}', 240),
('acesso_sem_escadas', 'Acesso sem escadas', 'gerais', 'Infraestrutura', '{}', 250);
