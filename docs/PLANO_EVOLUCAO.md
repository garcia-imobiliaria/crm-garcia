# Plano de evolução — Garcia Imóveis

> Roteiro vigente desde 13/10/2026: [docs/plan/README.md](plan/README.md). Este arquivo fica como histórico das etapas e decisões de setembro.

## Entrega de 25/09/2026 — permissões de imóveis e interface

- Interface interna renovada com identidade Garcia: navegação lateral verde, cabeçalho de usuário, cartões de imóveis, estado vazio, foco de teclado e adaptação a celular. Login e recuperação reutilizados.
- Perfil Marketing disponível no cadastro; pode consultar campos de divulgação e gerenciar fotos, sem criar/editar dados gerais/excluir imóveis ou revisar pedidos. Endereço exato, coordenadas e identificadores internos são omitidos da resposta da API de imóveis para esse perfil. Vídeos ainda dependem do módulo de mídias.
- visivel_corretores é separado de publicado_site. Corretor consulta seus cadastros e os compartilhados; gestão vê todos. Novos e antigos começam restritos, preservando os demais campos. Cadastros legados sem criador ficam sob gestão; não foi atribuído um corretor por inferência. Financeiro legado foi preservado como consulta, para não invalidar contas antigas.
- Corretor edita seu cadastro diretamente; alteração textual/estruturada de imóvel compartilhado de outro usuário gera pedido com valores anteriores e propostos. Uma pendência por corretor/imóvel. Gestão aprova ou recusa; aprovação é transacional, revalida o cadastro e bloqueia sobrescrita caso os campos tenham mudado. A negativa preserva o cadastro. Pedidos de imóveis excluídos podem ser recusados, mas não aprovados.
- Tela de alterações com comparação, filtros de status, paginação e histórico. Contadores de alterações e exclusões pendentes na navegação. Corretor acompanha apenas seus pedidos; Marketing/Financeiro não têm acesso. Sem push ou envio externo nesta entrega.
- Fotos locais também respeitam a visibilidade na leitura. Fotos externas já publicadas continuam nos fornecedores originais; não há como revogar suas URLs através deste CRM. Corretores não alteram fotos de terceiros; pedidos de mudança de mídia ainda não foram implementados.
- Migração 009 aplicada no banco local após backup. Conferidos hashes e contagens dos campos anteriores: 83 imóveis, 2 usuários, 1172 fotos, 53 contatos, 91 vínculos de proprietário e 0 mídias preservados. Nenhum dado fictício foi criado no cadastro real.
- Aprovação técnica: 8 testes unitários, 24 testes de integração, sintaxe, lint, build e smoke completo do painel. QA visual de portfólio e pedidos, aprovação como gerente, envio pelo formulário como corretor e histórico em 390 × 844 sem rolagem horizontal. Testes isolados encerrados e limpos.
- Os servidores que já estavam nas portas 3000/3001 não foram encerrados: não foi possível identificar seus comandos com segurança nesta sessão. Reiniciar os processos locais conhecidos pelo usuário para garantir que carreguem a nova API/interface.
- Próximo bloco sugerido: cadastro e vínculo de clientes/proprietários, complementação dos imóveis e Arquivo. Agenda/leads, site público, mapas e demais módulos ainda não compõem uma Fase 1 concluída. 2FA e demais controles de prontidão continuam pendentes.


Consolidado em 24/09/2026 a partir do pedido anexado e dos requisitos anteriores. Este arquivo distingue confirmação de negócio, proposta técnica e decisão ainda aberta. ESCOPO é a referência funcional; PENDENCIAS registra execução.

**Execução atual:** etapas 1, 2A e 3A concluídas. Catálogo com 25 opções, migração 005 aplicada, API e formulário/detalhe funcionando, testes e QA visual aprovados. Etapa 2B implementada: migração 006, sete combinações, seleção múltipla e diária de referência; 24 testes de API, smoke do painel, lint e build aprovados. QA visual específico de 2B aguarda navegador disponível. Próxima fatia: filtros ampliados. O diagnóstico abaixo retrata a situação encontrada antes dessas entregas.

## Diagnóstico atualizado

| Situação | Evidência no projeto |
| --- | --- |
| Funcionando | Login, cookie protegido no painel, permissões, CRUD básico, detalhe/fotos importadas, máscara de valores, ViaCEP, filtros básicos/paginação, criação de usuários e revisão de exclusões |
| Parcial | Cadastro cobre parte das colunas; proprietários existem no banco sem editor; fotos são URLs sem upload; venda/aluguel/dupla finalidade não cobrem temporada; `nome_condominio` não equivale a um vínculo confirmado |
| Ausente | Catálogo/vínculos de características, temporada e combinações adicionais, mapa interativo, busca espacial, site público no repositório, mobile e demais módulos maiores |
| Bloqueio para mapa | Consulta em 24/09: **83 imóveis, zero com latitude/longitude completas**. O histórico anterior de 84 imóveis é uma fotografia anterior; não restaurar registros excluídos durante a operação |
| Cuidado com dados legados | 53 registros têm nome de condomínio/edifício; tipos vêm em grafias diversas do Imobzi. Não inferir nem reclassificar o acervo automaticamente |
| Base técnica reutilizável | Express/controllers/validações/SQL parametrizado, helper transacional, migrações com checksum, testes isolados, Next Server/Client Components |

## Referências verificadas e limitações

- [Site atual da Garcia](https://www.garciaimoveis.com.br/): conteúdo acessível pela ferramenta de consulta; observados preço, tipo/localização, área, dormitórios, vagas, banheiros, suítes e filtro por característica. Isso confirma recursos existentes no site, não uma reprodução visual completa. Cores exatas, logo e espaçamentos precisam de inspeção visual/ativos oficiais antes da etapa visual.
- [Urban](https://vivaurban.z2app.com.br/empreendimentos): inacessível na ferramenta nesta análise. Manter como referência principal e revisar quando acessível; não inventar sua aparência.
- Captura do Imobzi fornecida: lista compacta à esquerda e mapa dominante à direita, com marcadores e agrupamentos. Adaptar a distribuição para dois cartões internos e mapa menor, sem copiar o menu extenso ou a marca do Imobzi.

## Plano priorizado por dependências

| Etapa | Objetivo/entregas | Dependências | Critérios de conclusão |
| --- | --- | --- | --- |
| 1. Escopo e diagnóstico | Integrar os novos pedidos, manter requisitos antigos e distinguir duas aplicações | Código, documentos, banco e referências | Estado real registrado, etapas/dependências e decisões abertas rastreáveis |
| 2A. Dados de características | Catálogo extensível, vínculo explícito com condomínio, características por imóvel | Migração aditiva; compatibilidade com importação | Dados antigos preservados, IDs estáveis, constraints/FKs/índices e testes de persistência |
| 2B. Finalidades | Venda/aluguel/temporada em combinações, preços semânticos por finalidade | Diária de referência confirmada; compatibilidade com importador e clientes atuais | Migração das finalidades sem perder registros, cadastro/edição e API concordam; nenhuma finalidade fictícia apenas no filtro |
| 2C. Localização | Coordenadas existentes no schema acessíveis no cadastro, origem/precisão do ponto e estratégia de preenchimento | Verificar campos disponíveis do Imobzi e plano de geocodificação/Google; credenciais quando necessárias | Salvar/reabrir coordenadas; distinguir sem localização; preenchimento confirmado, nunca inventado |
| 3A. Cadastro estruturado | Características categorizadas, contexto por tipo/condomínio, tratamento explícito de incompatibilidades | 2A | Criar, reabrir, editar/remover seleção com persistência; rejeitar dados inválidos e alterações indevidas por perfil |
| 3B. Completar cadastro em fatias | Demais campos, proprietários/captador/responsável, publicação e fotos | Modelos existentes; regras de copropriedade; armazenamento e marca d'água para upload | Cada grupo tem UI, validação, persistência, detalhe e teste; registrar o que ainda falta, sem chamar o formulário inteiro de completo antes disso |
| 4. Filtros essenciais | Finalidade Todos/Venda/Aluguel/Temporada, status, busca/localização/tipo; avançados para valores, áreas, quartos e características | 2B e 3A; decisões de unidade/preço | Filtros ativos/limpar/totais/paginação coerentes, URLs compartilháveis, consulta reutilizável pela lista e mapa |
| 5. Lista + mapa internos | Dois cartões na área de resultados; mapa menor, seleção bidirecional, viewport, reenquadramento e contagens | 2C e 4; provedor e política de mapas | Filtros e área aplicados no servidor; marcadores não limitados à página atual; mouse/teclado/toque, sem localização acessível, contagem por bairro distinta de clusters |
| 6. Site público | Contrato público seguro, catálogo/detalhe responsivos, referência Urban e identidade Garcia | 3–5; política de publicação/endereço e decisão de colunas; referência/ativos visuais | Testes negativos de vazamento de campos, apenas imóveis autorizados, preços respeitam configuração, desktop/celular verificados |
| 7. Qualidade e produção | Usabilidade, acessibilidade, desempenho, contas/sessões, backups, observabilidade e deploy | Aplicados desde cada fatia, com fechamento antes de produção | Testes e QA visual, restauração validada, limites operacionais e ambiente seguro documentados |
| 8. Aplicativo interno | Avaliar uso/offline/notificações/dispositivos, reuso de regras/API e opções de tecnologia | Fluxos internos estabilizados e necessidades levantadas | Decisão técnica fundamentada; nenhum app ou framework escolhido antecipadamente |

**Ajustes na ordem pedida:** dividir preparação de dados em características, finalidades e localização evita esperar por credenciais de mapas para melhorar o cadastro. Coordenadas vêm antes de exibir o mapa porque nenhum imóvel está localizado hoje. Características precedem seus filtros. Validação/permissões/acessibilidade básica pertencem a cada entrega, não ficam adiadas até a etapa 7. Upload continua no plano e depende de armazenamento; não bloqueia o catálogo estruturado.

## Requisitos confirmados

- Separação sistema interno/site público, futuro aplicativo interno sem implementação agora.
- Características categorizadas e distintas entre privativo/condomínio; seleção condicionada ao contexto sem perda silenciosa.
- Finalidade Todos como padrão; Venda, Aluguel e Temporada; imóvel pode combinar finalidades. Status inicial continua disponível, preservando o escopo anterior.
- Lista interna com dois cartões e mapa menor, integração bidirecional, viewport, reenquadramento, contagens reais por bairro e acesso aos imóveis sem ponto.
- Site público conciso, responsivo, avançados recolhidos e objetivo de três colunas.
- **Resposta recebida:** preços nos cartões públicos, respeitando `mostrar_valor_site` individual.
- **Resposta recebida:** preservar mapa útil e reduzir para duas colunas públicas quando necessário.
- **Resposta recebida:** temporada com diária de referência; sem reservas e calendário nesta etapa.
- Permissões já confirmadas anteriormente continuam válidas, inclusive exclusão mediante revisão para corretor.

## Propostas técnicas (não são novos requisitos de negócio)

- Catálogo em tabela própria, com código estável, categoria/grupo e tipos aplicáveis; associação N:N com imóveis. Evita texto livre duplicado e permite filtros sem procurar na descrição.
- `em_condominio` com três estados: sim, não e não informado. Não preencher automaticamente pelo nome importado.
- Em mudanças incompatíveis, preservar seleção na tela e bloquear o salvamento até remover explicitamente as opções indicadas ou cancelar a mudança de contexto. Estruturas privativas como quadras não dependem de condomínio.
- Reutilizar `mobiliado`, `aceita_pet`, contagens, áreas e custos existentes; não duplicá-los no catálogo.
- Finalidades implementadas como seleção múltipla na interface, serializada nos sete códigos canônicos do campo existente. Essa opção mantém compatibilidade e evita duas fontes de dados para sincronizar. Diária em campo próprio; importador bloqueia atualização de registro com Temporada até revisão do conflito, pois ainda não conhece essa finalidade.
- Centralizar a construção dos filtros de imóveis na API antes de criar endpoints de marcadores/contagens. Reutilizar o predicado; paginação deve afetar cartões, não o universo de marcadores.
- Contagens por bairro usam bairro+cidade+UF e indicam se refletem filtros/viewport. Normalizar espaços/caixa e tratar bairro ausente; não fundir nomes parecidos sem revisão.
- Manter latitude/longitude no banco; avaliar PostGIS para polígonos/raio conforme plano anterior. A escolha prévia de Google Maps/geocodificação continua como direção; captura do Imobzi não autoriza trocar automaticamente por outro provedor.
- API pública por lista explícita de campos; cálculo de preço visível feito na API, não apenas escondido em CSS. Precisão do endereço/ponto público depende de decisão do usuário.

## Catálogo inicial implementado na primeira fatia

| Categoria | Grupo | Opções |
| --- | --- | --- |
| Imóvel | Ambientes | Cozinha, suíte master, lavabo, área de serviço, escritório, varanda gourmet |
| Imóvel | Estruturas privativas | Churrasqueira, piscina, quadra de futebol, quadra poliesportiva, sauna, jardim — todos explicitamente privativos |
| Condomínio | Lazer compartilhado | Churrasqueira, piscina, quadra de futebol, quadra poliesportiva, sauna, salão de festas, academia e playground |
| Condomínio | Segurança/serviços | Portaria 24 horas, vigilância/monitoramento |
| Informações gerais | Infraestrutura | Energia solar, água individualizada, acesso sem escadas |

Cozinha e áreas de serviço podem existir em imóveis comerciais. Suíte master é sugerida para tipos residenciais/rurais. Quadras e demais estruturas privativas não são proibidas para casas, lotes ou imóveis fora de condomínio. Tipos importados conhecidos têm aliases para apresentação contextual, sem modificar o texto persistido; tipos não reconhecidos permanecem preservados e não recebem classificação inventada.

## Decisões aguardadas

| Decisão | Quando bloqueia |
| --- | --- |
| Precisão de endereço/coordenadas e critérios completos de publicação pública | Antes de criar contrato/API pública |
| R2/S3 e política de arquivos/marca d'água | Upload e remoção de arquivos externos |
| Credenciais/provedor para mapas/geocodificação e confirmação de pontos | Mapa e preenchimento automático de coordenadas |
| Fonte oficial Imobzi × CRM e tratamento de conflitos | Sincronização automática/importação de novos atributos |

As decisões pendentes não impedem o trabalho em características. Não cobrar resposta antecipada para detalhes que ainda não afetam a próxima fatia.

## Demais requisitos preservados

Continuam no backlog: contatos/leads/histórico/WhatsApp, funil e match, visitas/calendário, gestão de aluguéis com proprietário/inquilino/pagador separados e taxas, contratos Word/PDF, anexos tipados, orientação solar, responsáveis/captação, placa/exclusividade, portais/XML por finalidade, marca d'água, auditoria/métricas e histórico de mercado. Financeiro requer levantamento específico antes de regras de cobrança. Ver ESCOPO e PENDENCIAS para os detalhes anteriores.

## Decisão vigente — execução local (25/09/2026)

A Fase 1 será desenvolvida e validada localmente antes de qualquer contratação. PostgreSQL permanece no computador; fotos ficam em pasta local configurável. Preservar os dados e usuários existentes. Render, Supabase e outros fornecedores são somente possibilidades para avaliação posterior. Contratação, migração e ajustes de produção ocorrerão após validação local. Google Maps é o provedor desejado, mas o mapa real depende de chave, internet e faturamento habilitado; sem acesso, registrar integração externa como pendente, sem considerar simulação como teste concluído. O mesmo princípio vale para o Grupo OLX.

Referência de planejamento mais recente: cerca de 8 usuários iniciais, cobertura de toda a Paraíba, aplicação web instalável e mapa interno/público; contornos de terrenos na Fase 2. Os números de imóveis informados são aproximados e sobrepostos; não somar locados e publicados ao cadastro geral nem alterar dados com base nesses números. A matriz nova de permissões ainda deve ser implementada; os perfis e regras antigos listados neste documento não representam essa entrega.
