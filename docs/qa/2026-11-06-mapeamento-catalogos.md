# QA — Mapeamento, venda e integração dos catálogos (06/11/2026)

## Alterações

- Vínculos em rascunho, confirmação atômica com a ficha e validação no servidor: dentro ou até 50 metros da borda. Imóveis sem localização não são oferecidos para novo vínculo.
- Criação de imóvel retorna à ficha da área e conserva o rascunho. Cancelar não persiste os vínculos.
- Venda da área exige data, comprador e valores individuais; reutiliza o fechamento de imóveis na mesma transação. Falhas e concorrência não deixam vendas parciais.
- Imóveis mostra áreas disponíveis; Arquivo mostra negociadas e pode incluir o estoque atual, identificado separadamente.
- Balão, medidas externas, barra de ferramentas, tela cheia, filtro por contorno e modalidades sincronizadas. Cores de borda e preenchimento separadas; ficha vazia mantém a estrutura abaixo do mapa.

## Verificação

- Build de produção e TypeScript da API passaram. Permanece aviso preexistente de `process.exit` em instrumentation/Edge.
- Dois testes unitários de contorno/proximidade passaram, incluindo sentido inverso, interior, pontos próximos à borda e distâncias nos cantos.
- Oito testes Chrome passaram na rodada de integração: interface e retorno com rascunho, pins/Street View desativado, permissões, negociação atômica/concorrência, distância, catálogos e regressão do fechamento original. Os três cenários adicionais de KML/entrada de Mapeamento também passaram na rodada anterior.
- Acessibilidade em 1280 e 390 px, sem transbordamento horizontal. Corrigido contraste insuficiente detectado no teste de fechamento.
- Lint direcionado de nove arquivos novos/refeitos sem erros; não equivale à aprovação do lint de todo o repositório.
- Banco descartável com dados fictícios. Nenhuma importação ou alteração de cadastros reais.

## Limites da verificação

- Mapas simulados no navegador para testar seleção, controles e integração sem chamadas pagas. As capturas desses testes não representam o posicionamento visual real das janelas do Google nem a imagem de satélite. A aparência sobre imagens reais continua sujeita à configuração da conta Google.
- Street View permanece desativado enquanto o faturamento estiver adiado; nenhum evento é consumido nessa condição.
- A suíte stack do Vitest exige Mailpit, indisponível neste ambiente. As regras de API desta entrega foram exercitadas pelo Playwright contra API e banco reais descartáveis, sem afrouxar a exigência de Mailpit.
- Sem commit ou push.
