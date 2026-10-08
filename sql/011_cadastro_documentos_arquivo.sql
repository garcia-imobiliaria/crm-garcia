ALTER TABLE imoveis ADD COLUMN dados_complementares JSONB NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(dados_complementares)='object');
ALTER TABLE imoveis ALTER COLUMN titulo DROP NOT NULL;
CREATE TABLE arquivo_eventos (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), imovel_id UUID REFERENCES imoveis(id) ON DELETE SET NULL,
 dados JSONB NOT NULL, data_evento DATE NOT NULL, origem VARCHAR(30) NOT NULL CHECK(origem IN ('imobiliaria','concorrente','externo')),
 criado_por UUID NOT NULL REFERENCES usuarios(id), criado_em TIMESTAMPTZ NOT NULL DEFAULT now(), atualizado_em TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE imovel_documentos (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), imovel_id UUID NOT NULL REFERENCES imoveis(id) ON DELETE CASCADE,
 tipo VARCHAR(30) NOT NULL CHECK(tipo IN ('termo_venda','termo_locacao','overlay','ficha_cadastral','contrato','inteiro_teor','outros')),
 nome VARCHAR(160) NOT NULL, conteudo BYTEA NOT NULL CHECK(octet_length(conteudo)<=10485760),
 criado_por UUID NOT NULL REFERENCES usuarios(id), criado_em TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX ON imovel_documentos(imovel_id);
INSERT INTO caracteristicas(codigo,nome,categoria,grupo,grupos_tipo,ordem) VALUES
 ('sala_estar','Sala de estar','imovel','Ambientes','{residencial,comercial,rural}',51),
 ('sala_tv','Sala de TV','imovel','Ambientes','{residencial,rural}',52),
 ('cozinha_integrada','Cozinha integrada com área de serviço','imovel','Ambientes','{residencial,rural}',53),
 ('area_servico_isolada','Área de serviço isolada','imovel','Ambientes','{residencial,comercial,rural}',54),
 ('dependencia','Dependência','imovel','Ambientes','{residencial,rural}',55),
 ('varanda','Varanda','imovel','Ambientes','{residencial,comercial,rural}',56),
 ('studio_beleza','Studio de beleza','condominio','Lazer compartilhado','{residencial}',201),
 ('spa','SPA','condominio','Lazer compartilhado','{residencial}',202),
 ('cinema','Cinema','condominio','Lazer compartilhado','{residencial}',203),
 ('recepcao','Recepção','condominio','Segurança e serviços','{comercial}',221),
 ('auditorio','Auditório','condominio','Segurança e serviços','{comercial}',222);

ALTER TABLE contatos ADD COLUMN criado_por UUID REFERENCES usuarios(id) ON DELETE SET NULL;
