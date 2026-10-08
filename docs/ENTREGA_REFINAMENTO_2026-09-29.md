# Cadastro, ficha e mídia — 29/09/2026

## Cadastro e edição

- Endereço compacto: cidade, bairro, UF e CEP na mesma linha em desktop; UF menor. Tipo de cadastro sem título redundante e com largura pelo conteúdo.
- Defaults somente para novos cadastros: Residencial, Apartamento, Pronto e Disponível. Valores existentes não são sobrescritos por padrões novos.
- Selects gerais em linha, interruptores junto ao texto e acionados somente no controle (também por teclado). Valores/encargos vêm imediatamente depois de Dados gerais, incluindo modalidades. Prefixo R$ alinhado ao valor.
- Estrutura dividida em dois blocos internos, com campos numéricos compactos e ordem solicitada. Quantidades antigas retiradas da interface permanecem preservadas no cadastro.
- Área comum depende do tipo/uso do imóvel, sem pergunta de pertencimento ao condomínio. Nome do empreendimento no placeholder. Catálogo ampliado com 49 atributos; rótulos sem sufixos redundantes. Área de serviço isolada e Vigilância e monitoramento foram desativados para novas seleções; vínculos anteriores permanecem visíveis para revisão.
- Pontos próximos são textos livres adicionáveis/removíveis.
- Proprietários, captador e corretores pesquisam a mesma base de contatos acessível ao perfil. Vários proprietários/corretores permitidos; propriedade dividida igualmente na inclusão/remoção, com edição individual e total obrigatório de 100%. Cônjuge fica no contato, editável pelo nome vinculado. Usuários internos legados não foram convertidos em contatos por inferência; nomes anteriores aparecem até substituição explícita.
- Um contato pode participar de vários vínculos. Não foi criada outra tabela de proprietários como pessoas; vínculos de propriedade continuam na tabela já existente. Leads/compradores continuam dependendo dos respectivos módulos.
- Exclusividade unificada na interface; flags antigas preservadas. Removido o controle geral Exibir preço no site; mantidos os controles por modalidade. Destaque fica junto ao Grupo OLX e segue indisponível sem cota conectada, mesmo com publicação habilitada.

## Ficha

- m² do imóvel/bairro/cidade em colunas ao lado do preço em desktop; adaptação em telas estreitas.
- Valor efetivo de venda registrado no Arquivo tem prioridade sobre anúncio no m² individual e nas referências de imóveis comparáveis. As referências continuam usando a amostra autorizada de anúncios disponíveis do mesmo tipo/cidade; não equivalem a um índice estatístico de todas as vendas históricas.
- Características em azul. Documentos recolhidos inicialmente; lista e qualidade seguem apenas os tipos aplicáveis. Anexos Outros aparecem pelo nome do arquivo. Anexos antigos fora do contexto permanecem no banco, sem exclusão automática.
- Controles de divulgação em cada canal. Ajustes rápidos com exclusividade. Fechamento aceita comissão opcional em reais, sem cálculo/divisão/pagamento automático.

## Mídia

- Selecionar todas e exclusão em lote com confirmação; validação transacional para não remover parcialmente uma seleção desatualizada.
- Arraste pela alça, posição numérica (inserindo e deslocando as seguintes), definição de capa e remoção das setas.
- Título de foto editável, salvo ao sair do campo; metadado não modifica o arquivo original.
- Permissões anteriores preservadas; zero downloads/exclusões externos.

## Validação e dados

- 51 testes de regras/API/integração aprovados; revalidação dos testes de qualidade após adaptação dos cômodos ao formulário.
- ESLint dos componentes alterados, sintaxe da API, build de produção e smoke Next + Express + PostgreSQL aprovados.
- QA no navegador com dados temporários: defaults, alinhamento monetário, teclado dos interruptores, ponto próximo livre, criação de contato/cônjuge, vínculo simultâneo nos três papéis e salvamento de imóvel. Galeria: título, posição numérica, seleção de todas e arraste confirmados. Largura de 390 px sem transbordamento horizontal no formulário/galeria. Sem erros JavaScript na revisão.
- Migração 012 aplicada após pg_dump. Hashes e contagens dos campos anteriores preservados: 83 imóveis, 1.172 fotos, 53 contatos, 91 vínculos, 2 usuários. Nenhum dado de teste deixado no acervo real; schema e pasta temporários de QA limpos.
- Backup e conferência: pasta `work/backup-revisao29` no workspace desta conversa.
- Google Maps/OLX continuam dependentes de configuração externa, sem contratação automática. ViaCEP não respondeu na revisão visual; preenchimento manual foi validado.
