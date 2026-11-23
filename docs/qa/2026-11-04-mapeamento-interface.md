# Mapeamento — conferência de interface em 04/11/2026

Conferidos o mapa, a ficha informativa e a edição separada na branch `Mapeamento`, com dados fictícios em banco descartável. A interface foi inspecionada em 1280 px e 390 px, mantendo o padrão de cards e barra de salvar do cadastro de imóveis.

| Tela/fluxo | Perfil | Resultado | Classificação |
| --- | --- | --- | --- |
| Ficha e edição | Gerente | Cards separados; título, cor recolhida, opacidade, imóveis, responsáveis e permissões. Salvamento retorna à área selecionada. | Verificado |
| Seleção de imóveis | Gerente | Pesquisa adiciona cartão removível; vínculo permanece após salvar a ficha. | Verificado |
| Pins | Corretor, gerente, administrador | Nome solicitado após marcar; seleção, renomeação e confirmação de exclusão. Criador e administrador editam; outros usuários não editam o pin. | Verificado |
| Acesso aos pins | Marketing e financeiro | Alteração e exclusão recusadas pela API. | Verificado |
| Street view desativado | Gerente | Arraste mostra aviso discreto; não reserva eventos nem solicita panorama. | Verificado com mapa simulado |
| Importação KML | Gerente | Prévia e reimportação preservando versão e estilo quando não há alteração. | Verificado |
| Acessibilidade da edição | Gerente | Sem violações graves/críticas no axe, incluindo celular; sem rolagem horizontal da página. | Verificado |

## Validação

- Seis testes Playwright passaram, usando Chrome instalado e banco descartável.
- Dois testes unitários de comparação de contornos passaram.
- Build de produção e TypeScript concluídos usando Node. O comando de build via Bun apresentou incompatibilidade local com `--bun` em `NODE_OPTIONS`; o build direto do Next com Node passou.
- Lint dos cinco componentes da nova ficha/Street View e do validador de respostas: nenhum erro; permanecem avisos de documentação JSDoc.
- A suíte stack requer Mailpit, indisponível neste ambiente. Os cenários de autorização, validação e concorrência da exclusão dos pins também foram executados pelo Playwright contra a API real de teste.
- CRM local: login e health check da API responderam HTTP 200.

## Limites da conferência

As imagens reais do Google e a cobertura azul de Street View não foram aprovadas visualmente: o usuário adiou o faturamento. O teste de arraste usa um mapa simulado e não demonstra disponibilidade de panoramas. `NEXT_PUBLIC_STREET_VIEW_ENABLED=false` permanece como padrão; a futura ativação exige configurar o Google Cloud e recompilar.

As capturas ficam em `e2e/test-results/`, ignoradas pelo Git. Nenhum dado real foi alterado pelos testes, e nenhum commit foi feito.
