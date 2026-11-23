# QA — Ajustes de mapa, ficha e negociação (06/11/2026)

## Entregue

- Medidas com fundo proporcional ao texto e à escala da fonte. Balões compactos ancorados no vértice norte, com enquadramento automático. Roda do mouse ativa no Mapeamento.
- Barra alinhada entre os catálogos. Aviso de ausência de coordenadas não sobrepõe o link da área selecionada.
- No Arquivo, áreas negociadas permanecem visíveis. Exibir mapeamento inclui/retira somente áreas atuais.
- Ficha: mesma paleta para borda e preenchimento; valor/descrição no bloco 02; imóvel, proprietário e captador em um card removível. Vínculos continuam sendo gravados apenas ao salvar.
- Cadastro de imóveis: aceita financiamento persistido; condomínio antes do IPTU; três grupos de atributos expansíveis.
- Venda da área inteira: comprador único, com valor total quando não há imóvel vinculado; com vínculos, total calculado pelos valores individuais.
- Venda por imóvel: comprador e valor individual para cada vínculo. Validação de compradores, data não futura, centavos, lista completa de imóveis e versões. Uma transação evita fechamentos parciais e duplicidade concorrente.

## Evidências

- Regressões primeiro falharam: financiamento era rejeitado pela API; ordem antiga dos cards; negociação sem imóvel e compradores diferentes retornavam 400.
- Dois testes unitários de apresentação passaram.
- Oito cenários de navegador/API passaram ao longo da rodada: cadastro de imóveis, catálogo/Arquivo, ficha/rascunho, dois fluxos de pins e três cenários de negociação/distância.
- Venda sem imóvel realizada pela interface no banco descartável; compradores individuais conferidos no histórico. Inclui concorrência, perfis, dados inválidos e rollback.
- Build de produção e TypeScript da API passaram. Acessibilidade e largura em desktop/celular verificadas; cards unificados inspecionados visualmente.
- Lint direcionado executado. Permanecem erros anteriores em componentes legados de mapa e no repositório de mapeamento (tipagem de consultas, refs e convenções); isso impede declarar o lint global aprovado. Build ainda apresenta o aviso anterior de instrumentation/Edge.

## Limites

- Dados fictícios e banco descartável; nenhum cadastro real negociado ou importado.
- API Google configurada para enquadrar automaticamente os balões. Testes de interação usam mapa simulado; não certificam a renderização final sobre satélite real. Faturamento/Street View continuam adiados.
- Sem push. Commits separados por tarefa, conforme solicitado.

## Complemento — medidas, alinhamento e comprador

- Fonte das medidas ampliada em 10% sobre o tamanho anterior, com a mesma função em Mapeamento, Imóveis e Arquivo.
- Barra compartilhada passou a usar flex: o teste reproduziu um desnível de 6,7 px e agora verifica centros alinhados em Imóveis e Arquivo.
- Botão + ao lado do comprador, tanto para a área quanto por imóvel. Abre cadastro de contato em diálogo; salvar seleciona o novo contato, cancelar mantém a negociação.
- Três testes unitários e dois cenários de navegador passaram. O fluxo de comprador verifica cancelamento, criação real no banco descartável, seleção automática e preservação de data/valor. Build passou; lint dos componentes alterados sem erros, com avisos de documentação. Nenhuma alteração de cliente real.
