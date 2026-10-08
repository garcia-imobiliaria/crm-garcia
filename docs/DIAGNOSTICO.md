# Diagnóstico e registro de evolução

Análise inicial: 23–24/09/2026. Leitura de ESCOPO, PENDENCIAS, README, SQL, todos os arquivos de aplicação e scripts próprios; dependências e artefatos gerados não foram tratados como código do projeto. Na primeira análise não havia AGENTS.md. Na evolução seguinte, `web/AGENTS.md`/`CLAUDE.md` passaram a orientar o trabalho no Next; os guias locais de Server/Client Components e Route Handlers foram consultados.

## Evolução atual — características estruturadas, 24/09/2026

**Foco posterior: somente login Garcia.** Tela com logo local, visual centralizado, botão verde, mostrar senha e confirmação obrigatória. Documentos legais mantidos como pendentes por solicitação do usuário, sem bloquear acesso nem registrar aceite de texto inexistente; quando publicados/configurados, o histórico usa versão conferida pelo backend. Recuperação via Gmail implementada com link temporário de uso único e revogação de sessões após troca de senha. Migrações 007/008 aplicadas sem alterar credenciais existentes ou dados de imóveis. 26 testes de API e smoke do painel aprovados, além de lint/build/sintaxe. Falta credencial SMTP e validação de entrega real; remetente autorizado `garcia@garciaimoveis.com.br`. Navegador indisponível para QA visual. Alterações anteriores de filtros/coordenadas foram preservadas, sem ampliar esse escopo durante o trabalho no login.

**Retomada — Temporada:** migração 006 aplicada e campos anteriores dos 83 imóveis conferidos por contagem/resumo antes e depois. Sete combinações de finalidade, diária de referência, seleção múltipla no formulário, preços das finalidades ativas no detalhe/cartão e filtro de Temporada. Omissão de valores/desmarcação preserva os preços existentes. Importador sem suporte a Temporada bloqueia a atualização desse registro para revisão, sem sobrescrever fotos/dados. Validação: 7 testes unitários, 17 de integração, smoke do Next compilado, sintaxe, lint e build aprovados. Navegador indisponível nesta retomada: QA visual específico das novas finalidades permanece pendente; a validação visual abaixo pertence à etapa anterior de características.

- Requisitos do pedido anexado integrados ao ESCOPO sem remover módulos anteriores. Plano e dependências em [PLANO_EVOLUCAO.md](PLANO_EVOLUCAO.md).
- Migração 005 aditiva: catálogo com 25 opções, associação N:N e `em_condominio` opcional. Nenhuma inferência pelo nome do edifício; nenhum tipo importado reclassificado.
- API autenticada para catálogo, validação contextual, gravação transacional e recuperação de códigos/metadados. Edição parcial preserva associações omitidas; contexto incompatível causa rollback integral.
- Formulário e detalhe reutilizados: categorias, opções condicionadas ao tipo/condomínio, retenção explícita das seleções incompatíveis, estados vazios e campos mobiliado/aceita pet existentes.
- 6 testes unitários + 14 de integração aprovados, smoke do Next compilado aprovado, sintaxe/lint/build sem falhas. Cobertura nova inclui permissões, persistência, contexto, catálogo inativo e compatibilidade com registros legados.
- QA no navegador com dados fictícios em schema isolado: cadastro, reabertura, edição, teclado e layout desktop/tela estreita (390 × 844). Verificados bloqueio de incompatibilidades e preservação das seleções. Não foi teste em aparelho físico nem auditoria visual completa dos módulos anteriores.
- Migração aplicada ao banco local após testes: os 83 imóveis presentes antes da 005 preservaram seus campos anteriores, verificados por contagem e resumo dos dados. Todos continuam com vínculo de condomínio não informado; zero associações foram inferidas. Nenhum schema de teste restante, servidores temporários encerrados.
- Próximo passo: combinações de finalidade e diária de temporada, depois filtros ampliados. Localização precisa de preenchimento real: zero imóveis com latitude/longitude completas. Site público exige política de exposição; upload exige decisão de armazenamento.

As seções seguintes preservam o diagnóstico e as verificações da entrega anterior. Contagens e limitações de navegador ali descritas são históricas, não o estado atual.

## Arquitetura e situação encontrada

- **Web:** Next 16.3.6 (App Router), React 19.2.8, JavaScript e Tailwind 4. Listagem/detalhe/edição renderizados no servidor, formulário e login no cliente.
- **API:** Express 4, CommonJS, `pg`, JWT e bcrypt. Rotas/controllers/middlewares separados; consultas parametrizadas; sem ORM.
- **Banco:** PostgreSQL; imóveis, fotos, contatos, proprietários, mídias e usuários. UUIDs, índices de busca/capa, triggers de atualização e FKs com cascata.
- **Dados encontrados:** 84 imóveis, 1.172 fotos, 53 contatos e 2 usuários administradores ativos. Nenhum cadastro existente foi alterado nesta entrega.
- **Integrações existentes:** Imobzi por scripts de importação/exploração; ViaCEP no formulário. Não há upload, armazenamento de arquivos, WhatsApp, integração de leads/portais, Google Maps ou aplicação mobile.
- **Versionamento:** somente `web` tem `.git`; havia modificações e arquivos sem commit antes da análise. API, SQL e documentação da raiz precisam ser incluídos em uma estratégia de versionamento unificada. Nenhum histórico foi removido/reinicializado.
- **Verificação inicial:** lint sem erros e com dois avisos sobre imagens; API não tinha testes automatizados, apenas script que criava um registro real. README do web era o padrão do Next.

## Bloqueadores corrigidos nesta etapa

| Problema encontrado | Correção |
| --- | --- |
| CRUD aberto e cadastro anônimo de administrador | Autenticação em todas as operações internas, permissões verificadas na API e criação de usuários só por administrador |
| JWT no localStorage, ignorado pelas páginas | Intermediário HTTP no Next, cookie HttpOnly, chamadas autenticadas no servidor, logout e expiração |
| Perfil/estado da conta desatualizado no token | Consulta do usuário ativo e perfil atual em cada requisição |
| API fixa em localhost e conflito de portas padrão | URL configurável no servidor, rotas relativas no navegador, painel na porta 3001 |
| Números vazios, payloads incorretos e PUT sem validação | Normalização, limites do schema, whitelist, validação por finalidade e transação na atualização |
| Tipos reais do Imobzi não cabiam no seletor | Preservação/exibição do tipo importado, sem converter cadastros |
| Referência baseada em relógio, sujeita a colisão | Referência aleatória de 64 bits, mantendo formato IMV e limite de 20 caracteres; índice único preservado |
| Falha ao obter conexão fora do tratamento de erro | Helper transacional com liberação de conexão e encaminhamento de falhas para JSON de erro |
| Primeiros 100 imóveis sem paginação e indisponíveis misturados | Paginação com total, busca/filtros e padrão de disponíveis definido no escopo |
| Sem fluxo de exclusão para corretor | Solicitação, fila, aprovação/recusa, registro de decisão e transação com locks |
| Substituição parcial de fotos ao falhar importação | Transação por imóvel/contato, preservação da galeria omitida e fallback de capa |
| Teste antigo escrevia registros permanentes | Testes unitários, PostgreSQL isolado e smoke usando o build real do painel |

## Decisões importantes

1. Preservar Express + PostgreSQL + Next; sem novas dependências de runtime. Reutilizar formulário, máscara de moeda, ViaCEP e galeria.
2. Permissões fornecidas pelo usuário: administrador/gerente/corretor criam e editam; administrador/gerente excluem; corretor pede exclusão e aguarda aprovação/recusa; financeiro consulta. Administração de novas contas restrita ao administrador.
3. Solicitações pendentes não inativam o imóvel automaticamente. O pedido mantém o cadastro até aprovação; isso evita antecipar a exclusão que depende de revisão. Uma pendência por imóvel evita decisões simultâneas duplicadas.
4. Corretores acompanham seus próprios pedidos; administradores/gerentes revisam todos. A revisão guarda o título/código mesmo após remover o imóvel.
5. Não mesclar e-mails duplicados nem reclassificar tipos importados automaticamente. A migração bloqueia duplicidade de e-mail equivalente, preservando contas para revisão humana.
6. Edições enviam apenas campos alterados. Imóvel legado sem preço pode receber correção de descrição; alterar finalidade/preço exige consistência dos preços associados.
7. Disponível significa `status=disponivel` e `ativo` diferente de falso. Filtro inativo inclui o marcador legado `ativo=false`; alteração explícita para disponível/inativo sincroniza esse marcador, sem reescrever o acervo inteiro.
8. A migração 004 é aditiva e aplicada com transação/checksum. As três migrações originais foram preservadas. Latitude/longitude já existem no schema; PostGIS será necessário para as operações espaciais planejadas, não para simplesmente guardar um ponto.
9. Não executar importações reais enquanto a política de conflitos Imobzi × CRM não estiver definida. Não criar site público usando os endpoints internos atuais.

## Validação desta entrega

- 5 testes unitários da API e 10 testes de integração com PostgreSQL.
- Integração cobre migração repetível, e-mail único normalizado, login, conta inativa, mudança de perfil, todos os perfis, cadastros/edições, validação, filtros, exclusão direta, aprovação/recusa, concorrência e rollback com fotos.
- Smoke do Next compilado + Express + PostgreSQL cobre cookie HttpOnly, ausência de JWT no corpo entregue ao navegador, proteção de origem, páginas autenticadas, restrição do financeiro, edição, pedido, revisão e logout.
- Sintaxe da API, lint do web e build de produção verificados. Não existe configuração de TypeScript/typecheck neste projeto.
- Inspeção visual no navegador não executada: nenhuma superfície de navegador disponível na sessão. Responsividade foi ajustada no código; falta confirmar visualmente em desktop e celular.
- Migração 004 aplicada ao banco local. Conferir resultados finais e próximos passos em PENDENCIAS.

## Pendências técnicas e funcionais

**Próxima etapa:** upload e gerenciamento de fotos, após definir armazenamento, acesso público/privado e marca d'água; completar os campos e vínculos do imóvel (proprietários já existem no banco).

**Antes de produção:** recuperação/troca de senha e gestão de contas, revogação de sessão, limite de login no proxy de entrada, backups/restauração, logs operacionais, monitoramento, domínio/HTTPS, pipeline de deploy e versionamento integral. Auditoria geral de alterações ainda não existe; somente decisões de exclusão ficam registradas.

**Consistência de importação:** padronizar catálogo de tipos com decisão de negócio; status desconhecido ainda cai no fallback original de disponível; mapear número, custos, características e mídias que o importador não cobre; deduplicar o cliente HTTP do Imobzi; definir fonte oficial, conflitos e remoções; revisar percentuais de coproprietários (importação hoje assume 100% por vínculo), paginação/cursors e contadores de falhas. Não executar sincronização automática antes dessas definições.

**Escopo maior ainda ausente:** contatos/leads e histórico, funil, visitas, WhatsApp, portais/XML, anexos e contratos, financeiro/aluguéis, mapa/áreas, valor por m² agregado, site público e mobile. O módulo financeiro exige levantamento específico antes de implementar regras de cobrança, taxas e responsabilidades.
