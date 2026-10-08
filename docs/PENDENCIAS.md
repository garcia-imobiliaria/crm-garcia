# Pendências — CRM Imobiliário

## Entrega de 29/09/2026 — refinamento do cadastro, ficha e mídia

Ajustes do texto anexado implementados: formulário compacto/reordenado, catálogo ampliado, contatos pesquisáveis com vários vínculos e percentuais, documentos contextuais recolhidos, preço efetivo de venda no m², comissão opcional e nova edição de fotos (seleção em lote, arraste, posição e título). Ver `docs/ENTREGA_REFINAMENTO_2026-09-29.md` para limites, compatibilidade e validações. Migração 012 aplicada com backup e preservação do acervo. A gestão de contatos está disponível dentro do cadastro; telas independentes de clientes/leads e integrações ainda são etapas futuras.

## Retomada de 28/09/2026 — estado atual

- Cadastro, ficha, documentos e Arquivo manual entregues conforme `docs/ENTREGA_CADASTRO_FICHA_2026-09-27.md`. Os blocos antigos abaixo são histórico e não representam todos os itens ainda pendentes.
- Fechamento confirmado pela gestão agora gera evento no Arquivo e atualiza status, preservando preço anunciado e eventos anteriores. Interface em Ajustes rápidos da ficha; histórico de negócios na mesma página.
- Ver `docs/ENTREGA_FECHAMENTO_2026-09-28.md` para comportamento e limites. 48 testes aprovados, lint, build e smoke do painel aprovados. Sem migração nova ou alteração do acervo real.
- Próxima fatia: gestão completa de clientes/proprietários, seguida de leads/funil/agenda. Google Maps e publicação/retirada real nos portais aguardam configuração das integrações. Não considerar a Fase 1 concluída.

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


## Entrega de 25/09/2026 — início da Fase 1 local

- Decisão de operação local registrada em docs/PLANO_EVOLUCAO.md; nuvem e contratação adiadas.
- Criada cópia do código anterior e backup PostgreSQL. Backup restaurado em banco temporário e comparado por contagem e resumo dos registros: 83 imóveis, 2 usuários e 1.172 fotos preservados. Banco temporário removido após conferência. Configurações com segredos não foram copiadas para os arquivos de código nem expostas.
- Implementada galeria no detalhe do imóvel: upload local JPEG/PNG/WebP, até 10 MB/foto e 60 fotos/imóvel; capa, ordem e remoção com confirmação. Fotos importadas preservadas. Pasta apps/api/uploads configurável via UPLOAD_DIR; nenhuma migração do banco real necessária.
- Fotos locais são servidas somente com autenticação e vínculo existente. Escrita autorizada para administrador/gerente ou corretor criador. A matriz inteira de visibilidade e edição de terceiros ainda não foi implementada. Marketing tem pontos de integração para fotos, mas ainda não é um perfil disponível no cadastro.
- Verificações aprovadas: 8 testes unitários, 20 de integração, sintaxe, lint, build e smoke web com upload/leitura/remoção através do intermediário do painel. Testes usam schema e pasta temporários e não enviam e-mail real.
- QA visual: login com usuário fictício, upload de imagem pela interface, troca de capa e conferência de carregamento das imagens; galeria verificada em viewport de 390 × 844, sem transbordamento horizontal no corpo. Ambiente temporário encerrado e limpo.
- O atalho npm local está quebrado; usadas chamadas diretas ao Node sem alterar configurações globais. Comandos equivalentes estão no README.
- Próximo bloco: implementar a matriz nova de acesso/visibilidade, perfil Marketing e pedidos de edição de terceiros; preservar dados e regras já confirmadas. Também pendentes: otimização das imagens, tratamento de plantas, limpeza controlada de órfãos e configuração de backup recorrente. Não considerar a Fase 1 completa.


## Registro atual — 24/09/2026

### Foco atual: somente login Garcia
- Ajuste de UI solicitado: nova logo simples em 75% da largura, placeholders, ícone de olho, erros de obrigatoriedade ao desfocar, fundo cinza e card/campos bege. Cores em `apps/web/app/components/LoginForm.module.css`.
- Implementado: identidade visual com logo local, card central, fundo claro, botão verde, mostrar/ocultar senha, mensagens de erro e carregamento.
- Atualização solicitada: checkbox removido e API aceita login somente com e-mail/senha. Rodapé Garcia com links de Termos/Privacidade; documentos seguem pendentes. Nenhum aceite automático é gravado; histórico anterior preservado. JWT de 8 horas e cookie HttpOnly reutilizados; redirecionamento para `/`.
- Implementado: recuperação por e-mail, telas de solicitação/nova senha, tokens de uso único com validade de 30 minutos, hash no banco, limite de tentativas e invalidação de sessões antigas. Gmail `garcia@garciaimoveis.com.br` configurado como remetente.
- Falta configuração externa: preencher `SMTP_PASS` com a credencial apropriada, permitida pela conta Google Workspace, e validar entrega real. Nenhum e-mail real foi enviado durante o desenvolvimento. Termos/Privacidade permanecem pendentes conforme solicitado.
- Verificado: 7 testes unitários + 19 de integração, smoke do painel com recuperação/nova autenticação, lint, sintaxe e build aprovados. Migrações 007/008 aplicadas, com preservação de dados anteriores de usuários e imóveis. QA visual pendente: nenhum navegador conectado nesta sessão.
- Pedido registrado: armazenamento local de fotos por enquanto. Nenhum upload implementado nesta etapa exclusiva do login.
- Filtros ampliados/coordenadas da frente anterior têm alterações em andamento; não são uma entrega concluída deste módulo. Mapa e API/site público continuam pendentes.

### Concluído nesta etapa
- [x] Diagnóstico do código, documentação, integrações e banco existente: [detalhes](docs/DIAGNOSTICO.md).
- [x] Login integrado ao painel, cookie HttpOnly, expiração, logout e API autenticada.
- [x] Permissões confirmadas pelo usuário e tela de cadastro de novas contas pelo administrador.
- [x] Corretor solicita exclusão; administrador/gerente aprovam ou negam; histórico de decisão preservado.
- [x] Validação de cadastro/edição, campos numéricos vazios, IDs, paginação e falhas de conexão.
- [x] Compatibilidade com tipos importados e edição parcial de dados legados.
- [x] Disponíveis por padrão, busca, filtros, totais e paginação no painel.
- [x] Importações com transação por registro e proteção contra remoção de galeria omitida.
- [x] Migração 004, comandos de instalação/migração, configuração de ambiente e README operacional.
- [x] Testes unitários, integração com PostgreSQL isolado e smoke do painel compilado.
- [x] Escopo consolidado para sistema interno, futuro aplicativo e site público; etapas e dependências em [PLANO_EVOLUCAO](PLANO_EVOLUCAO.md).
- [x] Migração 005: catálogo de 25 características, associação por imóvel e vínculo explícito com condomínio, sem reclassificar dados importados.
- [x] Cadastro, edição e detalhe com características do imóvel, do condomínio e gerais; mobiliado/aceita pet reutilizam os campos existentes.
- [x] Mudanças de tipo/condomínio preservam seleções e exigem revisão explícita das incompatibilidades; validação também na API.
- [x] Fluxo de criar, reabrir e editar verificado no navegador, incluindo tela estreita e uso por teclado, com dados isolados.
- [x] Temporada com diária de referência, sete combinações de finalidade, seleção múltipla no formulário, preços por finalidade ativa e filtro de Temporada. Migração 006 aplicada sem alterar dados anteriores.
- [x] Importador impede sobrescrita de imóveis com Temporada enquanto não existir mapeamento/revisão do conflito; demais importações mantêm o comportamento anterior.

### Em andamento
- Evolução progressiva do cadastro: características e finalidades implementadas (2A/3A/2B). Próxima fatia: filtros ampliados, identificação/remoção individual dos filtros ativos e características. Falta QA visual específico da seleção múltipla de finalidades; o navegador não estava disponível nesta retomada.

### Resultado das verificações
- 7 testes unitários e 17 testes de integração da API aprovados; smoke do painel compilado aprovado, incluindo Temporada, combinações, diária, filtro e reabertura da edição.
- Sintaxe da API válida, lint do web sem erros/avisos e build de produção aprovado.
- Migrações 004 e 005 aplicadas no banco local. A 005 preservou os campos anteriores dos 83 imóveis existentes, conferidos por contagem e resumo dos dados antes/depois. Nenhuma característica nem vínculo com condomínio foi inferido para o acervo.
- Conferência final: 83 imóveis, zero com coordenadas completas, 25 características no catálogo e nenhum schema de teste restante. O registro anterior de 84 imóveis é histórico; não houve restauração de registros removidos na operação.
- Migração 006 aplicada: contagem e resumo de todos os campos anteriores dos 83 imóveis iguais antes/depois. A diária foi adicionada como campo opcional, sem preencher valores fictícios.
- QA visual do novo fluxo em desktop e viewport de 390 × 844, incluindo bloqueio de contexto incompatível, criação, reabertura, edição e teclado. Não equivale a teste em aparelho físico nem ao QA de todo o CRM.
- Servidores temporários dos testes encerrados; nenhum servidor foi deixado nas portas 3000/3001. O ambiente normal continua sendo iniciado pelo usuário conforme o README.

### Pendências priorizadas
1. **Filtros e QA:** validar visualmente as novas finalidades quando houver navegador; avançar filtros ativos, remoção individual, valores/áreas/quartos e características, mantendo totais e paginação coerentes.
2. **Completar cadastro:** demais campos e vínculos de proprietários já existentes no banco; upload/ordenação/capa/remoção de fotos após definir armazenamento e marca d'água.
3. **Localização e mapa interno:** salvar/reabrir coordenadas, estratégia de preenchimento real, dois cartões com mapa menor, seleção integrada, viewport e contagens por bairro. Hoje nenhum imóvel possui ponto completo.
4. **Site público:** contrato seguro e política de publicação/endereço; preços conforme configuração individual, mapa útil e layout responsivo baseado nas referências fornecidas.
5. **Prontidão de produção:** gestão de usuários, troca/recuperação de senha, sessões revogáveis, limite de login no proxy, backup/restauração, monitoramento, auditoria geral, QA dos demais fluxos e versionamento também de API/SQL/documentação.
6. **Confiabilidade de importação:** política de conflitos Imobzi × CRM, status desconhecidos, catálogo de tipos e percentuais de copropriedade; sem sincronização automática por enquanto.
7. **Módulos seguintes:** contatos/leads, histórico/funil, visitas, integrações, portais/XML, documentos/contratos e análises de mercado; levantar regras de aluguéis/financeiro. Planejar o app interno após estabilizar os fluxos, sem escolher framework antecipadamente.

### Decisões importantes
- Administrador, gerente e corretor criam/editam; administrador e gerente excluem; corretor solicita aprovação; financeiro consulta.
- A solicitação não remove nem inativa o imóvel antes da aprovação. Recusa preserva o cadastro; exclusão aprovada é definitiva e mantém o registro da decisão.
- Preservar a stack atual, os dados importados e as funcionalidades de moeda/CEP/galeria. Nenhuma dependência de runtime adicionada.
- Migrações novas são incrementais, transacionais e registradas com checksum. Não reaplicar o schema original sobre o banco existente.
- R2/S3, política de arquivos, credenciais externas e regras financeiras ainda precisam de definição antes das respectivas implementações.
- Nome de condomínio/edifício não confirma o vínculo: `em_condominio` admite sim, não e não informado. Estruturas privativas e compartilhadas têm códigos distintos.
- Características omitidas em uma edição são preservadas; lista vazia explícita remove as seleções. Alteração incompatível de contexto é rejeitada integralmente, sem remoção automática.
- Site público terá preços nos cartões respeitando `mostrar_valor_site`; o mapa tem prioridade e permite reduzir para duas colunas. Temporada usa preço de referência por diária, sem reservas/calendário nesta etapa.
- Finalidades continuam no campo existente, com sete códigos canônicos; seleção múltipla é convertida para esses códigos. Não há segunda fonte de dados para sincronizar. Desmarcar uma finalidade preserva seu preço no cadastro, mas deixa de anunciá-lo na listagem/detalhe.

## Histórico — Telas de Cadastro/Edição de Imóvel

Registrado em: sessão de ajustes pós-formulário de imóvel.

| # | Pendência | Categoria | Prioridade |
|---|---|---|---|
| 1 | Contraste/legibilidade do texto nos formulários | Visual (bug de tema) | **1 — Agora** |
| 2 | Formatação automática de moeda nos campos de valor | Frontend (máscara de input) | 2 — Em seguida |
| 3 | Preenchimento automático de endereço pelo CEP | Frontend + API externa (ViaCEP) | 3 — Em seguida |
| 4 | Upload de imagens no cadastro/edição | Arquitetura (armazenamento externo) | 4 — Por último |

## Por que essa ordem?

- **#1 primeiro:** é um bug (não uma melhoria), é rápido de corrigir, e deixa a tela legível pra testarmos os itens seguintes com conforto visual.
- **#2 e #3:** mudanças isoladas, só no `web`, sem depender de nada além do que já existe. Moeda antes de CEP por ser mais simples (não depende de serviço externo).
- **#4 por último:** é o item mais pesado — exige decidir e configurar um armazenamento externo de arquivos (ex: Cloudflare R2 ou S3), que ainda não existe no projeto. Vale fazer com calma, sem pressa dos outros itens pendurados nele.

## Status
- [x] 1. Contraste/legibilidade
- [x] 2. Formatação de moeda
- [x] 3. Integração de CEP (implementação existente: CEP → logradouro, bairro, cidade e estado via ViaCEP)
- [ ] 4. Upload de imagens

## Itens futuros (fora do escopo "base simples" de agora)

- **Busca de endereço livre (Google Geocoding API):** permitiria digitar o
  endereço completo numa tacada só (rua + número) e preencher bairro,
  cidade, estado e CEP automaticamente, sem precisar de Estado/Cidade
  preenchidos antes. Exige conta no Google Cloud + chave de API.
- **Mapa com pins e desenho de área (Google Maps, visão satélite):**
  ideia original do usuário — marcar localização por ponto E também
  desenhar a área do terreno/lote. Combina com o item acima.
  **Decisão de arquitetura já definida:** ao geocodificar um endereço ou
  desenhar uma área, **salvar a latitude/longitude (e a geometria, se for
  um polígono) no nosso próprio banco**, em vez de chamar a API do Google
  toda vez que a tela abrir — evita custo repetido e deixa o carregamento
  do mapa mais rápido. Vai exigir a extensão PostGIS no PostgreSQL
  (mencionado quando decidimos não usar lat/long no início do projeto).

## Revisão de 27/09/2026

Cards compactos, padrão Disponíveis, retorno com filtros, perfil na lateral direita e galeria ampliada implementados. Diagnóstico de fotos pequenas e versão maior concluídos. Ver docs/2026-09-27-interface.md para verificações e limites. A conferência visual desta revisão ainda depende de um navegador disponível. Google Maps, OLX e novos apontamentos dos formulários continuam pendentes.


## Grupo OLX — 29/09/2026

Preparação local implementada: conferência, mapeamento e exportação VRSync. Publicação real, hospedagem pública de fotos/feed e homologação continuam pendentes. Ver docs/INTEGRACAO_GRUPO_OLX.md. Botão Adicionar fotos da edição de mídia corrigido, sem seletor nativo redundante.
