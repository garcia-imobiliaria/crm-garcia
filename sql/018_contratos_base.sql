CREATE TABLE contratos_base (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), criado_por UUID NOT NULL REFERENCES usuarios(id),
 imovel_id UUID NOT NULL REFERENCES imoveis(id), titulo TEXT NOT NULL,
 dados JSONB NOT NULL, versao INTEGER NOT NULL DEFAULT 1,
 criado_em TIMESTAMPTZ NOT NULL DEFAULT now(), atualizado_em TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX contratos_base_criador ON contratos_base(criado_por);
CREATE TABLE contrato_versoes (
 contrato_id UUID NOT NULL REFERENCES contratos_base(id), versao INTEGER NOT NULL,
 dados JSONB NOT NULL, criado_por UUID NOT NULL REFERENCES usuarios(id), criado_em TIMESTAMPTZ NOT NULL DEFAULT now(), PRIMARY KEY(contrato_id,versao)
);
CREATE TABLE contrato_arquivos (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), contrato_id UUID NOT NULL REFERENCES contratos_base(id),
 versao INTEGER NOT NULL, nome TEXT NOT NULL, mime TEXT NOT NULL, conteudo BYTEA NOT NULL CHECK(octet_length(conteudo)<=10485760),
 criado_por UUID NOT NULL REFERENCES usuarios(id), criado_em TIMESTAMPTZ NOT NULL DEFAULT now()
);
