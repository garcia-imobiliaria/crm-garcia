# Ambientes na nuvem do CRM Garcia

Cada pull request para `dev` ganha uma **prévia** na nuvem, e cada push em `dev` atualiza a **homologação**. Tudo é implantado pelo GitHub Actions na Vercel (painel e API) e no Neon (PostgreSQL). Os dados são do Imobzi, **anonimizados**, e nenhum ambiente na nuvem guarda dados reais de clientes. A produção roda num servidor próprio: [`PRODUCAO.md`](PRODUCAO.md). Decisão completa: [`docs/plan/decisions/hosting.md`](../docs/plan/decisions/hosting.md).

## Como funciona

```text
navegador ──HTTPS──> painel (Vercel, gru1) ──bypass──> API (Vercel, protegida) ──> Neon (sa-east-1)
```

| Evento no GitHub              | O que acontece                                                                                                      |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| PR para `dev` aberto ou atualizado | Branch do Neon `preview/<branch>` (criado a partir de `dev`), migrações, API, painel e o endereço `https://<prefixo>-<branch>.vercel.app`. O endereço aparece num comentário do PR. |
| Push em `dev` (inclui merge)  | O mesmo, no branch do Neon `dev`, com o endereço `https://<prefixo>-staging.vercel.app`.                            |
| PR fechado                    | O branch do Neon `preview/<branch>` e o endereço da prévia são apagados.                                            |

- PRs do Dependabot não têm prévia: o GitHub não entrega os segredos do Actions a essas execuções. A CI roda normalmente.
- Workflow: [`.github/workflows/preview.yml`](../.github/workflows/preview.yml). Os nomes vêm de `tools/ci/src/preview-names.ts`.
- `apps/web/vercel.json` e `apps/api/vercel.json`: runtime Bun, região `gru1` (São Paulo) e deploy automático da Vercel desligado. Quem implanta é só o workflow.
- O painel é público e protegido pelo login do app. Nenhuma página é indexada por buscadores (`X-Robots-Tag: noindex`). A API fica atrás da proteção da Vercel, e só o painel a alcança, com o segredo de bypass.
- E-mails de recuperação de senha vão para uma caixa de teste (SMTP sandbox) e não são entregues a ninguém.

## 1. Configuração (uma vez)

### 1.1 Neon

1. Crie a conta em <https://neon.com> e um projeto na região **AWS São Paulo (sa-east-1)**.
2. Crie o branch **`dev`** a partir do branch principal, **sem data de expiração**. Ele é a homologação e a origem de todas as prévias. O console do Neon sugere uma expiração para branches novos. Um branch que expira não pode ter filhos (a criação das prévias falha com erro 400) e some na data marcada. Pelo terminal sai sem expiração: `bunx neonctl@2 branches create --name dev --project-id <id>`.
3. Anote o **Project ID** (Settings) e crie uma **API key** (Account settings → API keys).

### 1.2 Vercel

1. Crie a conta Hobby em <https://vercel.com> com o GitHub.
2. Crie **dois projetos** importando este repositório, sem implantar nada ainda:
   - `crm-garcia-web`: Root Directory `apps/web`, framework Next.js.
   - `crm-garcia-api`: Root Directory `apps/api`, framework Express.
3. Nos dois projetos, em Settings → General, marque **Include files outside the Root Directory** (os pacotes do monorepo ficam fora da pasta do app).
4. No `crm-garcia-api`: Settings → Deployment Protection → **Vercel Authentication** ligada para todas as implantações. Em **Protection Bypass for Automation**, gere um segredo e guarde-o.
5. No `crm-garcia-web`: Settings → Deployment Protection → Vercel Authentication **desligada** (o login do app protege o painel).
6. Anote o **Project ID** de cada projeto (Settings → General) e o **Team ID** da conta (Settings da conta).
7. Crie um **token** em Account Settings → Tokens, com escopo na sua conta.

### 1.3 Caixa de e-mail de teste

Crie uma caixa SMTP de teste gratuita (Mailtrap Email Sandbox ou similar) e anote host, porta (587 ou 465), usuário, senha e um remetente qualquer.

### 1.4 Cloudflare R2 (arquivos enviados)

Fotos, documentos e fotos de contatos ficam num bucket do R2 (decisão D9). Um bucket só serve a homologação e todas as prévias; cada ambiente grava e apaga só sob o próprio prefixo (`staging/`, `preview/<branch>/`).

1. Crie a conta em <https://dash.cloudflare.com> e ative o R2 (o plano gratuito pede um cartão; cobra só acima de 10 GB guardados, e os envios param em 8 GB, `ARMAZENAMENTO_LIMITE`).
2. R2 → Create bucket: nome `crm-garcia-dev`, **privado** (sem acesso público), dica de local **Eastern North America** (`enam`; o R2 não tem região na América do Sul, e esta é a mais próxima).
3. No bucket, Settings → Object lifecycle rules: regra que apaga objetos com prefixo `preview/` depois de **30 dias**. As prévias fechadas deixam os arquivos para essa regra.
4. R2 → Manage API tokens → Create API token: permissão **Object Read & Write**, só para esse bucket. Anote o Access Key ID, o Secret Access Key e o endpoint `https://<account-id>.r2.cloudflarestorage.com`.

Só fotos de imóveis de dados reais podem ir para o R2 antes da produção; documentos pessoais de clientes, não (D9, LGPD).

### 1.5 GitHub

Em Settings → Secrets and variables → Actions do repositório:

| Tipo     | Nome                        | Valor                                                     |
| -------- | --------------------------- | --------------------------------------------------------- |
| Variável | `PREVIEW_PREFIX`            | Início dos endereços, ex.: `crm-garcia` (minúsculas, números e hífen) |
| Variável | `NEON_PROJECT_ID`           | Project ID do Neon                                        |
| Segredo  | `NEON_API_KEY`              | API key do Neon                                           |
| Segredo  | `VERCEL_TOKEN`              | Token da Vercel                                           |
| Segredo  | `VERCEL_ORG_ID`             | Team ID da conta Vercel                                   |
| Segredo  | `VERCEL_PROJECT_ID_WEB`     | Project ID do `crm-garcia-web`                            |
| Segredo  | `VERCEL_PROJECT_ID_API`     | Project ID do `crm-garcia-api`                            |
| Segredo  | `VERCEL_API_BYPASS_SECRET`  | Segredo de bypass do `crm-garcia-api` (1.2, passo 4)      |
| Segredo  | `PREVIEW_JWT_SECRET`        | Gere com `openssl rand -base64 48`                        |
| Segredo  | `PREVIEW_SMTP_HOST`, `PREVIEW_SMTP_PORT`, `PREVIEW_SMTP_USER`, `PREVIEW_SMTP_PASS`, `PREVIEW_SMTP_FROM` | Caixa de teste (1.3) |
| Segredo  | `S3_ENDPOINT`               | Endpoint do R2 (1.4, passo 4)                             |
| Segredo  | `S3_BUCKET`                 | Nome do bucket (`crm-garcia-dev`)                         |
| Segredo  | `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` | Token do R2 limitado ao bucket (1.4, passo 4) |

Depois de implantar a API, o workflow chama `/health/armazenamento`: grava, lê e apaga 1 MB sob o prefixo do ambiente. Sem os segredos do R2, a API recusa iniciar na Vercel e a implantação falha.

### 1.6 Primeira implantação e primeiro administrador

1. Rode o workflow **Preview** num push em `dev`, ou abra um PR para `dev`. As migrações criam as tabelas no branch `dev` do Neon.
2. Crie o administrador no branch `dev`. Use a connection string **direta** (sem `-pooler`) do branch, copiada do painel do Neon:

   ```bash
   DATABASE_URL='postgresql://...' ADMIN_NOME='...' ADMIN_EMAIL='...' ADMIN_SENHA='...' \
     bun run --filter @crm/api usuario:inicial
   ```

   As variáveis exatas estão em `packages/domain/src/usuarios/administradorInicial.ts`. As prévias criadas depois copiam os usuários do `dev`. Prévias que já existiam não recebem o novo usuário: feche e reabra o PR, ou apague o branch `preview/<branch>` no Neon e publique de novo.
3. Hermano e os demais entram com usuários do próprio app, convidados pelo administrador; os convites chegam à caixa de teste (1.3).
4. Opcional, antes de carregar os dados reais (2.1), que substituem tudo: preencha a homologação vazia com dados fictícios, com fotos (ficam no R2 sob `staging/`). As prévias criadas depois copiam esses dados e mostram as mesmas fotos, mas não as apagam. O seed não lê a caixa de teste (1.3): antes, convide um gerente e um corretor em Usuários → Novo usuário e aceite os convites pelos e-mails da caixa.

   ```bash
   SEED_BASE_URL='https://<prefixo>-staging.vercel.app' SEED_ADMIN_EMAIL='...' SEED_ADMIN_PASSWORD='...' \
     SEED_GERENTE_EMAIL='...' SEED_GERENTE_PASSWORD='...' SEED_CORRETOR_EMAIL='...' SEED_CORRETOR_PASSWORD='...' \
     bun run db:seed
   ```

## 2. Uso diário

- **Ver uma mudança:** abra o PR para `dev` e espere o comentário com o endereço (alguns minutos).
- **Logs:** no projeto da Vercel, aba Logs (filtre pela implantação). Falhas do workflow ficam na aba Actions do GitHub.
- **Voltar uma versão:** reverta o commit em `dev` (PR de revert). A homologação é implantada de novo. As migrações não voltam sozinhas, então uma migração com problema se corrige com a próxima migração.
- **Banco de uma prévia estragado:** apague o branch `preview/<branch>` no painel do Neon e rode o workflow de novo (push no PR). Ele recria o branch a partir do `dev`.
- **Limites gratuitos:** o Neon free tem cerca de 10 branches. Feche PRs parados para liberar branches.

### 2.1 Dados reais anonimizados na homologação

A API do Imobzi não responde mais (401 em 24/11/2026). Os dados vêm da cópia local do Hermano (o `.7z` de 26/11/2026, congelado nessa data), anonimizada **nesta máquina** antes de ir para o Neon (F-17). A cópia bruta nunca sai daqui: os scripts recusam um banco que não seja local, e só o despejo verificado vai para a nuvem.

Os imóveis ficam reais: endereço, textos, links, fotos e ponto no mapa. Nomes, CPF/CNPJ, RG, telefones, e-mails e dados bancários de contatos, partes de contratos, proprietários de áreas mapeadas e de quem guarda a chave viram fictícios estáveis. Uma parte de contrato que é contato recebe o fictício dele. Os endereços das pessoas ficam. Nos demais textos, documentos, telefones, e-mails e nomes completos são cobertos (`[nome]`, `[fone]`). Os usuários do Hermano viram `Usuário importado N`, inativos. As tabelas do cadastro público (ramo `Cadastro`) e as fotos de contatos não vão.

Precisa de Docker e do `pg_dump`/`pg_restore` 18 (`postgresql-client-18`). Use pastas fora do repositório (aqui, `~/copia-hermano`).

1. Extraia o `.7z` (senha no gerenciador de senhas) para `~/copia-hermano`. Ele traz `crm-imobzi.dump`, `fotos/` e `manifesto-fotos.csv`.
2. Suba um PostgreSQL 18 só local e restaure a cópia duas vezes: `bruto` fica como chegou, `copia` é anonimizada.

   ```bash
   docker run -d --name crm-copia-pg18 -e POSTGRES_PASSWORD=copia-local -p 127.0.0.1:5442:5432 \
     -v ~/copia-hermano:/carga:ro postgres:18
   for banco in bruto copia; do
     docker exec crm-copia-pg18 createdb -U postgres "$banco"
     docker exec crm-copia-pg18 pg_restore --no-owner --no-privileges -U postgres -d "$banco" /carga/crm-imobzi.dump
   done
   ```

3. Prepare, anonimize e verifique (cada passo mostra só contagens). O último grava o despejo só se nenhum CPF, CNPJ, telefone, e-mail ou nome completo da cópia bruta sobrou:

   ```bash
   cd apps/api
   export BRUTO_URL=postgresql://postgres:copia-local@127.0.0.1:5442/bruto
   export COPIA_URL=postgresql://postgres:copia-local@127.0.0.1:5442/copia
   bun scripts/copia-local/preparar.ts
   bun scripts/copia-local/anonimizar.ts
   DESPEJO=~/copia-hermano/copia-anonimizada.dump bun scripts/copia-local/verificar.ts
   ```

   Se `verificar.ts` disser que algo sobrou, nada foi gravado: avise o agente com as contagens, que nunca mostram o dado.
4. Carregue na homologação com a connection string **direta** (sem `-pooler`) do branch `dev` do Neon. O script recusa um destino local, pelo pooler, com PostgreSQL abaixo de 16 ou com contatos de e-mail real. Ele apaga o banco do `dev`, restaura o despejo e devolve as contas da equipe que já estavam lá; as do seed (`@teste.example`) saem.

   ```bash
   DESTINO_URL='postgresql://...ep-....sa-east-1.aws.neon.tech/neondb?sslmode=require' \
   DESPEJO=~/copia-hermano/copia-anonimizada.dump bun scripts/copia-local/carregar.ts
   ```

5. As prévias criadas depois copiam esses dados. As que já existiam ficam com os antigos: feche e reabra o PR.
6. Limpe: `docker rm -f crm-copia-pg18` e apague `~/copia-hermano`. Guarde só o `.7z`, para a importação de produção (M1-07).

Repetir é seguro: os fictícios saem do id de cada registro, então outra carga dá os mesmos nomes.

## 3. O que ainda não funciona na nuvem

| Falha | Resolve |
| --- | --- |
| A Vercel limita o corpo da requisição a 4,5 MB: fotos e PDFs maiores não sobem. | F-02b (fotos reduzidas no navegador) e a hospedagem de produção (PDFs) |
| PDF de contratos: sem LibreOffice na Vercel. Use o Word. | F-04 (Gotenberg) |
| O limite de tentativas de login vale por instância, e a exclusão automática de documentos de contatos não roda. | F-03 |

## 4. Primeira implantação

Feita em 23/11/2026 (PR #16, commit `031653a`):

- A conta Hobby criou os endereços `<prefixo>-<branch>.vercel.app` e `<prefixo>-staging.vercel.app`.
- `vercel deploy` a partir da raiz do repositório respeitou o Root Directory de cada projeto.
- A API subiu com a entrada `src/app.ts`.
- Na prévia do PR, logo depois da implantação, o painel respondeu 503 duas vezes antes de alcançar a API. O workflow tenta de novo sozinho.

Falta confirmar: o valor de `NODE_ENV` nas funções da Vercel e a geração de um contrato na nuvem.
