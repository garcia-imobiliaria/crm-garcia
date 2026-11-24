# Ambientes na nuvem do CRM Garcia

Cada pull request para `dev` ganha uma **prévia** na nuvem, e cada push em `dev` atualiza a **homologação**. Tudo é publicado pelo GitHub Actions na Vercel (painel e API) e no Neon (PostgreSQL). Os dados são do Imobzi, **anonimizados**, e nenhum ambiente na nuvem guarda dados reais de clientes. A produção ainda não foi decidida. Decisão completa: [`docs/plan/decisions/hosting.md`](../docs/plan/decisions/hosting.md).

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
- `apps/web/vercel.json` e `apps/api/vercel.json`: runtime Bun, região `gru1` (São Paulo) e deploy automático da Vercel desligado. Quem publica é só o workflow.
- O painel é público e protegido pelo login do app. Nenhuma página é indexada por buscadores (`X-Robots-Tag: noindex`). A API fica atrás da proteção da Vercel, e só o painel a alcança, com o segredo de bypass.
- E-mails de recuperação de senha vão para uma caixa de teste (SMTP sandbox) e não são entregues a ninguém.

## 1. Configuração (uma vez)

### 1.1 Neon

1. Crie a conta em <https://neon.com> e um projeto na região **AWS São Paulo (sa-east-1)**.
2. Crie o branch **`dev`** a partir do branch principal, **sem data de expiração**. Ele é a homologação e a origem de todas as prévias. O console do Neon sugere uma expiração para branches novos. Um branch que expira não pode ter filhos (a criação das prévias falha com erro 400) e some na data marcada. Pelo terminal sai sem expiração: `bunx neonctl@2 branches create --name dev --project-id <id>`.
3. Anote o **Project ID** (Settings) e crie uma **API key** (Account settings → API keys).

### 1.2 Vercel

1. Crie a conta Hobby em <https://vercel.com> com o GitHub.
2. Crie **dois projetos** importando este repositório, sem publicar nada ainda:
   - `crm-garcia-web`: Root Directory `apps/web`, framework Next.js.
   - `crm-garcia-api`: Root Directory `apps/api`, framework Express.
3. Nos dois projetos, em Settings → General, marque **Include files outside the Root Directory** (os pacotes do monorepo ficam fora da pasta do app).
4. No `crm-garcia-api`: Settings → Deployment Protection → **Vercel Authentication** ligada para todas as publicações. Em **Protection Bypass for Automation**, gere um segredo e guarde-o.
5. No `crm-garcia-web`: Settings → Deployment Protection → Vercel Authentication **desligada** (o login do app protege o painel).
6. Anote o **Project ID** de cada projeto (Settings → General) e o **Team ID** da conta (Settings da conta).
7. Crie um **token** em Account Settings → Tokens, com escopo na sua conta.

### 1.3 Caixa de e-mail de teste

Crie uma caixa SMTP de teste gratuita (Mailtrap Email Sandbox ou similar) e anote host, porta (587 ou 465), usuário, senha e um remetente qualquer.

### 1.4 GitHub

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
| Segredo  | `IMOBZI_SECRET_KEY`         | Chave da API do Imobzi, usada só pela importação anonimizada (2.1) |
| Segredo  | `PREVIEW_SMTP_HOST`, `PREVIEW_SMTP_PORT`, `PREVIEW_SMTP_USER`, `PREVIEW_SMTP_PASS`, `PREVIEW_SMTP_FROM` | Caixa de teste (1.3) |

### 1.5 Primeira publicação e primeiro administrador

1. Rode o workflow **Preview** num push em `dev`, ou abra um PR para `dev`. As migrações criam as tabelas no branch `dev` do Neon.
2. Crie o administrador no branch `dev`. Use a connection string **direta** (sem `-pooler`) do branch, copiada do painel do Neon:

   ```bash
   DATABASE_URL='postgresql://...' ADMIN_NOME='...' ADMIN_EMAIL='...' ADMIN_SENHA='...' \
     bun run --filter @crm/api usuario:inicial
   ```

   As variáveis exatas estão em `packages/domain/src/usuarios/administradorInicial.ts`. As prévias criadas depois copiam os usuários do `dev`. Prévias que já existiam não recebem o novo usuário: feche e reabra o PR, ou apague o branch `preview/<branch>` no Neon e publique de novo.
3. Hermano e os demais entram com usuários do próprio app, criados pelo administrador.
4. Opcional, antes da importação anonimizada (2.1): preencha a homologação vazia com dados fictícios. Sem fotos, porque a Vercel ainda não guarda arquivos (F-02). As prévias criadas depois copiam esses dados.

   ```bash
   SEED_BASE_URL='https://<prefixo>-staging.vercel.app' SEED_ADMIN_EMAIL='...' SEED_ADMIN_PASSWORD='...' \
     bun run db:seed --no-photos
   ```

## 2. Uso diário

- **Ver uma mudança:** abra o PR para `dev` e espere o comentário com o endereço (alguns minutos).
- **Logs:** no projeto da Vercel, aba Logs (filtre pela publicação). Falhas do workflow ficam na aba Actions do GitHub.
- **Voltar uma versão:** reverta o commit em `dev` (PR de revert). A homologação é publicada de novo. As migrações não voltam sozinhas, então uma migração com problema se corrige com a próxima migração.
- **Banco de uma prévia estragado:** apague o branch `preview/<branch>` no painel do Neon e rode o workflow de novo (push no PR). Ele recria o branch a partir do `dev`.
- **Limites gratuitos:** o Neon free tem cerca de 10 branches. Feche PRs parados para liberar branches.

### 2.1 Dados do Imobzi na homologação

Em Actions → **Import Imobzi (anonymized)** → Run workflow, no branch `dev` (o workflow aparece na lista depois de chegar ao `main`). Ele grava no branch `dev` do Neon os imóveis, as características e os proprietários:

- **Reais:** tudo do imóvel, inclusive endereço completo, ponto no mapa, títulos, textos do anúncio, condomínio, links, preço, características e fotos (links para o Imobzi, que param de abrir se ele for cancelado).
- **Fictícios ou apagados:** nome, telefone e e-mail dos proprietários. Nos textos, documentos, telefones, e-mails e o nome completo dos proprietários viram `[documento]`, `[fone]`, `[e-mail]` e `[nome]`. Um primeiro nome, ou alguém que não é proprietário, continua no texto.
- Os dados são anonimizados na memória, antes da gravação. Se um CPF, CNPJ, telefone ou e-mail real aparecer no destino, nada é gravado e a execução falha.
- Rodar de novo atualiza os mesmos registros com os mesmos dados fictícios, e desfaz edições feitas na homologação nesses imóveis e contatos.
- As prévias criadas depois copiam os dados. As que já existiam, não.

## 3. O que ainda não funciona na nuvem

| Falha | Resolve |
| --- | --- |
| Fotos e documentos enviados se perdem (disco da função) e a Vercel limita o corpo a 4,5 MB. | F-02 (R2) |
| PDF de contratos: sem LibreOffice na Vercel. Use o Word. | F-04 (Gotenberg) |
| O limite de tentativas de login vale por instância, e a exclusão automática de documentos de contatos não roda. | F-03 |
| Contratos e contatos que não são proprietários não vêm na importação anonimizada (2.1). | Sem previsão |

## 4. Primeira publicação

Feita em 23/11/2026 (PR #16, commit `031653a`):

- A conta Hobby criou os endereços `<prefixo>-<branch>.vercel.app` e `<prefixo>-staging.vercel.app`.
- `vercel deploy` a partir da raiz do repositório respeitou o Root Directory de cada projeto.
- A API subiu com a entrada `src/app.ts`.
- Na prévia do PR, logo depois da publicação, o painel respondeu 503 duas vezes antes de alcançar a API. O workflow tenta de novo sozinho.

Falta confirmar: o valor de `NODE_ENV` nas funções da Vercel e a geração de um contrato na nuvem.
