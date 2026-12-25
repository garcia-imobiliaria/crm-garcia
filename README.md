# CRM Imobiliário

Painel interno em Next.js/React, API Express e PostgreSQL. O módulo atual cobre imóveis, características estruturadas, login/perfis, criação de usuários e aprovação de exclusões. O escopo completo está em [ESCOPO.md](docs/ESCOPO.md); a evolução é registrada em [PENDENCIAS.md](docs/PENDENCIAS.md) e [docs/DIAGNOSTICO.md](docs/DIAGNOSTICO.md). A ordem de implementação, dependências e decisões abertas estão em [docs/PLANO_EVOLUCAO.md](docs/PLANO_EVOLUCAO.md).

## Estrutura

| Pasta | Responsabilidade |
| --- | --- |
| `apps/api/src` | Rotas, autenticação, validação, controllers e acesso SQL parametrizado |
| `apps/api/scripts` | Administrador inicial, geocodificação e importação do Imobzi |
| `apps/api/test` | Testes unitários, integração com PostgreSQL e smoke do painel |
| `apps/api/scripts/imobzi/importar-*.ts` | Importação manual do Imobzi; pode atualizar dados locais. A API do Imobzi não responde mais ([`deploy/RUNBOOK.md`](deploy/RUNBOOK.md), 2.1) |
| `apps/web/app` | Painel, formulários e intermediário HTTP da API |
| `apps/web/lib` | Sessão, chamadas HTTP e formatação compartilhadas |
| `packages/database` | Esquema do banco (Drizzle), migrações geradas a partir dele e o comando que as aplica |

## Ambiente local

Pré-requisitos: Bun 1.5.0 ou superior e PostgreSQL 14 ou superior. Para subir o banco sem instalá-lo, use Docker com `bun run db:up`. A API e o painel são TypeScript; `bun run check` faz a checagem de tipos dos dois.

1. Na raiz do repositório, instale as dependências com `bun install` (workspaces Bun, um único `bun.lock`).
2. Para uma instalação nova, copie `apps/api/.env.example` para `apps/api/.env`. Preencha banco, senha e `JWT_SECRET`. Gere o segredo, por exemplo, com `bun -e "console.log(require('node:crypto').randomBytes(48).toString('hex'))"`. Não sobrescreva um `.env` já configurado.
3. Crie um banco PostgreSQL vazio com o nome configurado. Com Docker, `bun run db:up` (raiz) cria um PostgreSQL 16 local com o banco `crm_imobiliario`; use `DB_PASSWORD=postgres` e `DB_PORT=5432` no `.env`, ou `CRM_DB_PORT` para outra porta do host. Na raiz, execute `bun run db:migrate`: num banco vazio cria o esquema inteiro; depois aplica só as migrações novas e pode ser repetido.
4. O esquema vive em `packages/database/src/schema` (Drizzle). Para mudá-lo, edite o esquema, rode `bun run db:generate` (gera a migração SQL em `packages/database/migrations`), revise o SQL e faça commit dele; o CI recusa uma mudança de esquema sem a migração. Um banco criado pelas migrações SQL anteriores (com a tabela `schema_migrations`) é recusado: crie um banco vazio, rode `db:migrate` e depois `db:seed`.
5. Em banco novo sem usuários, defina `ADMIN_NOME`, `ADMIN_EMAIL` e `ADMIN_SENHA` no ambiente e execute `bun run --filter @crm/api usuario:inicial`. Havendo usuários, entre com um administrador existente e use **Novo usuário**.
6. Opcionalmente copie `apps/web/.env.example` para `apps/web/.env.local`. O padrão `API_URL=http://localhost:3000` corresponde à API local. A URL é usada somente no servidor; o navegador acessa `/api` no próprio painel.
7. Em dois terminais, na raiz:

```bash
# Terminal 1: API
bun run dev:api

# Terminal 2: painel
bun run dev:web
```

Abra **http://localhost:3001/login**. API: porta 3000; painel: porta 3001. As contas existentes continuam válidas. A sessão antiga em localStorage exige novo login; o painel remove essas chaves após entrar.

### Dados de exemplo

Para explorar o painel com dados realistas (80 contatos, 40 imóveis de todos os tipos, finalidades e status com fotos, proprietários e características, publicados no site e nos portais, eventos do Arquivo, um fechamento e pedidos pendentes), com os dois servidores no ar:

```bash
SEED_ADMIN_EMAIL=admin@exemplo.com SEED_ADMIN_PASSWORD='…' bun run db:seed
```

O comando usa a API do painel (`SEED_BASE_URL`, padrão `http://localhost:3001`), convida uma conta de gerente e uma de corretor, aceita os convites pelo Mailpit local e define uma senha aleatória (mostrada uma única vez) e **recusa** destinos que já têm imóveis, a menos que se passe `--allow-non-empty`. Com `--no-photos`, os imóveis ficam sem fotos, para ambientes que não guardam arquivos enviados (a homologação: [`deploy/RUNBOOK.md`](deploy/RUNBOOK.md)). Nunca aponte para um ambiente com dados reais. `bun run test:ambiente` sobe um ambiente descartável já com esses dados.

Mantenha uma instância de cada servidor. `EADDRINUSE` indica porta já ocupada: confira o terminal que já está executando o projeto antes de abrir outra instância; não encerre processos desconhecidos. Os testes usam portas temporárias e não dependem dos servidores de desenvolvimento.

## Configuração do login Garcia

O usuário de acesso continua sendo o e-mail cadastrado. O login usa `apps/web/public/garcia-logo-simples.png`, reduzida para 75% da largura anterior, placeholders, ícone de olho e indicação de campos obrigatórios ao desfocar. As cores estão centralizadas nas variáveis de `apps/web/app/components/LoginForm.module.css`. O JWT permanece no cookie HttpOnly e o acesso redireciona ao painel `/`.

Os documentos legais ficam pendentes, conforme solicitado. O rodapé contém somente texto e links, sem checkbox. Quando os documentos oficiais estiverem publicados, configure:

```dotenv
LOGIN_TERMOS_URL=https://seu-dominio/termos
LOGIN_PRIVACIDADE_URL=https://seu-dominio/privacidade
LOGIN_LEGAL_REVISAO=1
```

Os links acima são exemplos, não documentos publicados. Sem URLs, os links do rodapé exibem a indicação de conteúdo pendente. Nenhum aceite é exigido nem gravado pelo login; o histórico anterior é preservado.

`GET /api/login/config` fornece a configuração dos links; `POST /api/login` exige somente `email` e `senha`. Nenhum texto jurídico foi inventado pelo sistema.

### Recuperação por Gmail

As telas `/esqueci-senha` e `/redefinir-senha` estão integradas às rotas `POST /api/esqueci-senha` e `POST /api/redefinir-senha`. No ambiente local, host, porta e remetente já estão configurados; falta preencher `SMTP_PASS`:

```dotenv
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=garcia@garciaimoveis.com.br
SMTP_FROM=garcia@garciaimoveis.com.br
SMTP_PASS=
WEB_APP_URL=http://localhost:3001
```

Use uma credencial SMTP apropriada à conta. Para a autenticação por senha implementada, o Google oferece [senhas de app](https://support.google.com/accounts/answer/185833?hl=pt-BR) com verificação em duas etapas, quando permitidas pela política da conta/organização. Não coloque a senha na conversa, no frontend ou no versionamento. Se a organização não permitir senhas de app, será necessário configurar OAuth2 ou um relay autorizado. Em produção, `WEB_APP_URL` deve ser a origem HTTPS real do painel.

O banco guarda o histórico de aceites e os tokens de recuperação (tabelas `usuario_aceites` e `usuario_recuperacoes`), além da versão da sessão de cada conta. Um pedido válido envia link de uso único com validade de 30 minutos; o banco guarda somente seu hash. O token fica no fragmento do link, sem ir na URL de requisição ao servidor. A troca de senha invalida links e sessões antigas. O sistema não informa se um e-mail possui conta. Sem credenciais SMTP, informa indisponibilidade; não simula envio. Nos testes, o envio é interceptado e nenhuma mensagem real é enviada.

## Permissões da equipe

| Operação | Administrador | Gerente | Corretor | Financeiro |
| --- | --- | --- | --- | --- |
| Consultar imóveis | Sim | Sim | Sim | Sim |
| Criar/editar imóveis | Sim | Sim | Sim | Não |
| Excluir diretamente | Sim | Sim | Não | Não |
| Solicitar exclusão | Exclusão direta | Exclusão direta | Sim | Não |
| Aprovar/negar solicitação | Sim | Sim | Não | Não |
| Consultar solicitações | Todas | Todas | Próprias | Não |
| Criar usuários | Sim | Não | Não | Não |

Uma solicitação pendente mantém o imóvel disponível para operação. A aprovação exclui imóvel, fotos e vínculos associados, conforme as FKs existentes; contatos não são excluídos. O registro da decisão conserva código/título, solicitante, revisor e datas. A recusa mantém o imóvel e permite novo pedido. Uma exclusão direta por administrador/gerente resolve uma solicitação pendente como aprovada. O painel pede confirmação antes de uma exclusão definitiva.

## Sessão e API

- `POST /api/login` recebe e-mail/senha; a API retorna JWT de 8 horas. O painel armazena o token em cookie HttpOnly e SameSite Strict, sem expô-lo ao JavaScript.
- `GET /api/me` confirma a sessão. Toda requisição protegida consulta usuário ativo e perfil atuais no banco; desativação ou troca de perfil passa a valer imediatamente.
- O painel valida a origem das operações de escrita. Em proxy reverso, configure `APP_ORIGIN` com a origem pública exata (por exemplo, `https://crm.exemplo.com`).
- `CORS_ORIGINS` controla navegadores que acessam diretamente a API. Aplicativos futuros podem usar `Authorization: Bearer <token>`.
- Login tem limite local por IP do cliente, 20 tentativas em 15 minutos. O painel repassa à API o `X-Forwarded-For` que o proxy de entrada grava, e a API só confia nele vindo dos proxies configurados em `TRUST_PROXY` (em produção, `1`: o painel). Múltiplas instâncias da API exigem controle compartilhado.
- JWT emitido para outro cliente permanece válido até expirar, a conta ser desativada ou a senha ser redefinida. A redefinição invalida todas as sessões anteriores. O logout do painel remove seu cookie; ainda não existe revogação individual de tokens.

Endpoints de imóveis: `GET/POST /api/imoveis`, `GET/PUT/DELETE /api/imoveis/:id`. Atualizações são parciais e só aceitam campos permitidos. `GET /api/imoveis` usa disponíveis como padrão, `status=todos` inclui todos, e aceita `cidade`, `busca`, `tipo_imovel`, `finalidade`, `page` e `limit` (1–100). Venda/aluguel também incluem imóveis de dupla finalidade. A resposta informa `total` e `total_paginas`.

Pedidos: `POST /api/imoveis/:id/solicitacoes-exclusao`, `GET /api/solicitacoes-exclusao`, `POST /api/solicitacoes-exclusao/:id/revisao` com `{"decisao":"aprovar"}` ou `{"decisao":"negar"}`. Cadastro de usuário: `POST /api/usuarios`, exclusivo de administrador.

## Características e condomínio

A migração 005 adiciona um catálogo inicial de 25 características e seus vínculos com imóveis. O formulário e o detalhe separam estruturas privativas, características compartilhadas do condomínio e informações gerais. `mobiliado` e `aceita_pet` continuam nos campos existentes.

- `GET /api/caracteristicas`, autenticado, retorna catálogo e tipos conhecidos para apresentação contextual.
- Cadastro/edição aceitam `caracteristicas: ["cozinha", "quadra_futebol_privativa"]`, `em_condominio: true/false/null` e `nome_condominio`. `null` significa não informado; o nome não é usado para inferir o vínculo.
- O detalhe retorna os códigos em `caracteristicas` e os metadados em `caracteristicas_detalhes`.
- Em edição parcial, omitir `caracteristicas` preserva as associações; enviar `[]` remove todas. A gravação ocorre na mesma transação do imóvel.
- Ao alterar tipo ou vínculo com condomínio, seleções incompatíveis permanecem visíveis para revisão. O formulário e a API bloqueiam a gravação até a correção explícita. Características desativadas no catálogo preservam seleções existentes, sem permitir novas seleções.
- Imóveis importados mantêm seus tipos, nomes e dados; a migração não preenche características automaticamente. O catálogo pode evoluir por migrações aditivas, preservando códigos usados. Não existe editor de catálogo nesta etapa.

Filtros por característica, mapa e site público continuam nas próximas etapas; a estrutura de características já está disponível para essas evoluções.

## Finalidades e Temporada

A migração 006 amplia `finalidade` preservando os códigos existentes. São aceitos `venda`, `aluguel`, `venda_aluguel`, `temporada`, `venda_temporada`, `aluguel_temporada` e `venda_aluguel_temporada`. O formulário permite marcar uma ou mais opções e serializa na ordem venda/aluguel/temporada.

`valor_temporada` é um valor de referência por diária, com até duas casas decimais. Cadastro ou alteração de finalidade/preço exige valor positivo para cada finalidade selecionada. Edições de outros campos continuam permitidas para registros legados sem preço. Não há reservas, calendário ou cálculo de estadia.

Omitir um preço na edição preserva o valor anterior; desmarcar uma finalidade também não apaga seu preço. A listagem e o detalhe mostram apenas os preços das finalidades selecionadas. O formulário permite consultar/editar os valores preservados.

`GET /api/imoveis?finalidade=temporada` inclui todas as combinações com Temporada; venda/aluguel seguem a mesma regra. Sem finalidade, todas são incluídas. URLs antigas com combinações (por exemplo, `venda_aluguel`) mantêm correspondência exata.

`GET /api/imoveis?no_site=true` devolve só os imóveis no site (publicados, ativos e disponíveis ou em negociação, a mesma regra da vitrine pública) e `no_site=false`, todos os outros; outro valor responde 400. O Arquivo ignora o parâmetro.

O importador atual não conhece Temporada: ao encontrar um imóvel existente com essa finalidade, rejeita a atualização desse registro antes de alterar dados ou fotos e registra a falha para revisão manual. Não é executada importação automática nem inferida diária a partir do aluguel.

## Verificação

Os testes usam Vitest (executado com `bun --bun`, porque o código usa APIs do Bun) e Playwright para o e2e.

| Comando (na raiz)          | O que cobre                                                                 | Precisa de             |
| -------------------------- | --------------------------------------------------------------------------- | ---------------------- |
| `bun run test`             | Unitários da API e do painel                                                | —                      |
| `bun run test:integration` | Painel compilado + API por `/api/*`, como o navegador; casos internos da API | PostgreSQL e Mailpit (`bun run db:up`); faz build |
| `bun run test:smoke`       | Painel compilado + API por HTTP: sessão, cookies, CSRF, páginas, permissões | PostgreSQL; faz build  |
| `bun run test:e2e`         | Fluxos no navegador (Chromium): login, cadastro, permissões, vitrine        | PostgreSQL; faz build  |
| `bun run test:ambiente`    | Sobe o mesmo ambiente de teste para QA manual em http://localhost:3201      | PostgreSQL; build feito |

Também: `bun run check` (tipos), `bun run lint`, `bun run format:check` e `bun run build`. Antes do primeiro e2e, instale o navegador com `bunx playwright install chromium` na pasta `e2e`.

Integração, smoke, e2e e o ambiente manual criam um schema `crm_teste_<aleatório>` no banco do `.env`, usam contas fictícias (`<perfil>@teste.example`) e removem o schema ao terminar; não importam dados externos nem escrevem nos cadastros reais. O e2e bloqueia a rede externa (mapas, CEP). Deixe o processo terminar (no ambiente manual, Ctrl+C) para executar a limpeza; uma interrupção forçada pode deixar um schema temporário.

## Publicação e operação

- Nuvem: cada PR para `dev` ganha uma prévia e cada push em `dev` atualiza a homologação, na Vercel e no Neon, com dados anonimizados. Configuração, primeiro administrador, logs e limitações em [`deploy/RUNBOOK.md`](deploy/RUNBOOK.md). A produção ainda não foi decidida.
- Use HTTPS e `SESSION_COOKIE_SECURE=true`. Para testar `bun run start` localmente por HTTP, configure `SESSION_COOKIE_SECURE=false` somente no ambiente local. Em produção, o padrão é cookie Secure.
- Na raiz: `bun run build` e, em `apps/web`, `bun run start:production`; em `apps/api`: `bun run start`. As variáveis de produção estão marcadas em `apps/api/.env.example` e `apps/web/.env.example`. Com `NODE_ENV=production`, a API não inicia sem banco, `JWT_SECRET`, `WEB_APP_URL` e `CORS_ORIGINS` em HTTPS e `TRUST_PROXY`; o painel não inicia sem `API_URL` e `APP_ORIGIN`. A mensagem lista o que corrigir.
- Antes de migrações fora do desenvolvimento, mantenha backup verificado. Não edite uma migração já aplicada: crie a próxima.
- A API atual é interna e autenticada. Site público e feed de portais precisam de endpoints separados, restritos aos campos e imóveis autorizados para publicação.
- Importadores do Imobzi são manuais e podem sobrescrever dados locais. Não os agende como sincronização antes de definir qual sistema é a fonte oficial e como tratar conflitos.
- Upload, recuperação de senha, gestão completa de usuários, auditoria geral, backups operacionais e observabilidade ainda constam nas pendências. Esta entrega estabiliza o núcleo; não conclui todo o CRM de produção.

## Fotos e armazenamento

Abra o detalhe de um imóvel salvo para adicionar fotos, escolher capa, mudar ordem e remover com confirmação. JPEG, PNG e WebP, até 10 MB por arquivo e 60 fotos por imóvel. A primeira foto da ordem é a capa. Envios múltiplos são sequenciais: se um falhar, os anteriores permanecem salvos e a tela informa quantos foram confirmados.

Uma foto com metadados (posição, aparelho, autor), acima de 2560 px ou de 1,5 MB é guardada como JPEG de qualidade 82, com no máximo 2560 px no lado maior e sem metadados; o original não é guardado. As outras ficam como vieram. Os bytes são conferidos por assinatura; SVG e HTML não são aceitos.

Cada arquivo enviado é um **objeto** do armazenamento (tabela `objetos`, decisão [D9](docs/plan/decisions/storage.md)). Uma foto aponta para um objeto ou para um link externo (fotos importadas). O painel serve a foto em `/api/fotos/:id` a quem vê um imóvel ou um registro do Arquivo que a usa, com cache privado de um dia; o site público, em `/site/fotos/:id`, só para imóveis publicados. O fechamento copia as fotos para o Arquivo apontando para os mesmos objetos: remover a foto da galeria não a apaga do registro. Um objeto é apagado quando nada mais o usa, e uma limpeza apaga objetos sem uso há mais de uma hora.

- **Onde ficam:** `ARMAZENAMENTO=disco` (padrão) usa a pasta `UPLOAD_DIR` (padrão `apps/api/uploads`); `ARMAZENAMENTO=s3` usa um bucket compatível com S3 pelas variáveis `S3_*` do Bun. As chaves começam pelo prefixo do ambiente (`ARMAZENAMENTO_PREFIXO`: `local`, `staging` ou `preview/<branch>`), e um ambiente só apaga arquivos do próprio prefixo.
- **Limite:** os envios param, com mensagem, quando o total guardado chega a `ARMAZENAMENTO_LIMITE` bytes (8 GB por padrão).
- **Local:** `bun run db:up` também sobe um SeaweedFS (S3 em `http://localhost:8333`, bucket `crm`) para testar o driver S3.
- **Backup:** banco e armazenamento juntos, com gravações suspensas.

Rotas: POST /api/imoveis/:id/fotos recebe o conteúdo binário de uma foto com Content-Type image/jpeg, image/png ou image/webp; PUT /api/imoveis/:id/fotos/ordem recebe {ids: [...]} com a lista completa e a capa em primeiro; DELETE /api/imoveis/:id/fotos/:fotoId remove a foto; GET /api/fotos/:id entrega o arquivo. As respostas de galeria retornam a galeria atual. Lista desatualizada retorna 409.

## Permissões e interface — atualização de 25/09/2026

Esta seção substitui as regras antigas de consulta/edição de imóveis descritas acima. Use a migração 009 para instalações existentes (já aplicada no banco local desta entrega).

Administrador e Gerente veem e gerenciam todos os imóveis. Corretor vê apenas cadastros próprios e aqueles com visivel_corretores=true, inclusive na busca por ID e no acesso a fotos locais. A publicação no site usa um campo separado. O padrão é restrito; a gestão pode liberar cada imóvel no formulário de edição. Cadastros antigos sem criador não foram atribuídos automaticamente.

PUT /api/imoveis/:id por corretor não criador devolve 202, pendente=true e solicitacao_id; o cliente não deve tratar isso como alteração já aplicada. Campos de visibilidade de terceiros são bloqueados. GET /api/solicitacoes-edicao aceita status e page e retorna a fila/histórico; POST /api/solicitacoes-edicao/:id/revisao recebe decisao=aprovar ou negar, apenas para Admin/Gerente. Conflito de campos ou decisão repetida retorna 409. Pedido pendente pode ser recusado mesmo após exclusão do imóvel. O primeiro usuário continua administrador; não foi criado nenhum usuário real novo nesta entrega.

Marketing é um perfil suportado pelo banco/API/formulário de cadastro e gerencia fotos dos imóveis. A API reduz os campos desse perfil, inclusive omitindo endereço exato/coordenadas. Ele não pode alterar dados gerais, criar/excluir imóveis, cadastrar usuários ou revisar solicitações. Financeiro foi mantido para compatibilidade, com a consulta anterior. Contratos, funil, vídeos e módulos futuros terão suas permissões implementadas com os respectivos recursos. Mudanças de fotos de terceiros não são submetidas a aprovação nesta etapa: para corretores elas permanecem bloqueadas.

Reinicie a API e o painel caso estivessem abertos durante a atualização. Não inicie processos duplicados em 3000/3001. O teste opcional CRM_QA_VISUAL=1 mantém um ambiente temporário de smoke aberto até Enter, para conferência manual; ele usa dados fictícios e pode consultar URLs de fotos já existentes apenas como referência visual. Não interrompa à força: Enter continua os testes e executa a limpeza.
