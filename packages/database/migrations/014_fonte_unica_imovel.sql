-- Fonte única dos dados do imóvel: área do terreno na coluna `area_terreno`,
-- situação da obra na coluna `situacao` e proprietários em `imovel_proprietarios`.
-- Antes da implantação não há dados reais: sem conversão de linhas existentes.
ALTER TABLE imoveis
    ADD CONSTRAINT imoveis_dados_complementares_sem_duplicados
        CHECK (NOT dados_complementares ?| ARRAY['area_terreno', 'etapa', 'proprietarios', 'proprietario_id']),
    ADD CONSTRAINT imoveis_situacao_check
        CHECK (situacao IN ('lancamento', 'em_construcao', 'pronto'));
