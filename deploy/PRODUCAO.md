# Operação do CRM Garcia em produção

Roteiro para implantar e manter o painel em `https://crm.garciaimoveis.com.br` e o site em `https://garciaimoveis.com.br` num servidor só (VPS KVM 1 da Hostinger no Brasil, Ubuntu 24.04 LTS). Decisão: [`docs/plan/decisions/hosting.md`](../docs/plan/decisions/hosting.md). Prévias e homologação continuam na Vercel e no Neon ([`RUNBOOK.md`](RUNBOOK.md)).

## Como funciona

```text
navegador ──HTTPS──> caddy (80/443) ──> web (painel e site, Next :3000) ──> api (Express, :3000) ──> db (PostgreSQL 16)
```

| Arquivo | Função |
| --- | --- |
| `deploy/compose.yml` | Os quatro serviços, volumes, redes e verificações de saúde. As imagens da API e do painel vêm do GitHub Container Registry. |
| `deploy/api.Dockerfile`, `deploy/web.Dockerfile` | Imagens da API (aplica as migrações pendentes ao iniciar) e do painel. |
| `deploy/Caddyfile` | HTTPS automático (Let's Encrypt) para os dois domínios. O domínio do site mostra só a vitrine (`/site`), com o próprio `robots.txt`, `sitemap.xml` e página 404, e nunca leva ao CRM; `/site` no domínio do CRM redireciona para o domínio do site. Testado em `tools/ci/test/caddyfile.test.ts`. |
| `deploy/servidor.sh` | Prepara o servidor novo: usuário, SSH, firewall, atualizações, swap, Docker e pastas (seção 1). |
| `.github/workflows/deploy.yml` | A cada push em `main`: constrói as imagens, envia ao registro e atualiza o servidor por SSH (seções 3 e 4). |
| `deploy/.env.example` | Modelo do arquivo de ambiente do servidor. |
| `deploy/backup.sh`, `deploy/restore.sh` | Backup noturno para o Google Drive e restauração (seção 8). |
| `deploy/crm-backup.service`, `.timer` | Agendamento do backup no systemd (todo dia às 2h30, horário de Brasília). |

- **Só o Caddy expõe portas** (80 e 443). Banco, API e painel ficam numa rede interna do Docker; o Caddy alcança apenas o painel.
- **Dados em volumes nomeados:** `pgdata` (banco), `uploads` (fotos e documentos, `ARMAZENAMENTO=disco`), `caddy_data` (certificados). `docker compose down` preserva os volumes; **nunca** use `down -v` em produção.
- **Segredos** num único arquivo fora do repositório: `/etc/crm-garcia/producao.env`. A versão implantada fica em `/etc/crm-garcia/versao.env`, escrita pelo workflow.
- O servidor não guarda o código: o workflow copia para `/opt/crm-garcia/deploy` só os arquivos de `deploy/` usados lá.
- Logs de cada contêiner limitados a 5 arquivos de 10 MB.
- **Backups:** banco e fotos toda noite, 14 cópias no servidor e 14 no Google Drive da imobiliária (seção 8). **Não carregue dados reais antes do primeiro backup bem-sucedido no servidor** (seção 8.4).

## 1. Preparar o servidor (uma vez)

### 1.0 Contratar o servidor

1. Crie a conta na Hostinger com o grupo `sistemas@garciaimoveis.com.br`, para que a conta não dependa de uma pessoa.
2. Contrate o **VPS KVM 1** com localização **Brasil** e sistema **Ubuntu 24.04** (sem painel de controle).
3. No seu computador, se ainda não tiver uma chave: `ssh-keygen -t ed25519`. Ao configurar o servidor, cole a chave pública (`~/.ssh/id_ed25519.pub`) no campo de chave SSH. Anote o IPv4 (e o IPv6, se houver).
4. Ative a verificação em duas etapas na conta da Hostinger.

### 1.1 Rodar o preparo

Os comandos rodam no **seu computador**, na raiz do repositório. Primeiro, confira que o root aceita a sua chave (sem ela o script para no começo):

```bash
ssh -o PasswordAuthentication=no root@IP_DO_SERVIDOR true && echo chave ok
```

Se pedir senha ou recusar, rode `ssh-copy-id root@IP_DO_SERVIDOR` (pede a senha de root uma vez) e confira de novo. Depois:

```bash
scp deploy/servidor.sh root@IP_DO_SERVIDOR:
ssh -t root@IP_DO_SERVIDOR 'bash servidor.sh; passwd crm'   # a senha do crm serve só para o sudo
```

O `passwd crm` vai no mesmo comando, e roda mesmo se o script falhar, porque o script desliga o login de root por SSH: uma conexão nova como root é recusada, e sem a senha o `crm` não usa `sudo`. Guarde a senha do `crm` no gerenciador de senhas da empresa.

Se o script parar no meio (um espelho do Ubuntu com `404 Not Found`, por exemplo), espere alguns minutos e rode de novo. Se ele já tiver passado da etapa "SSH só por chave", o root não entra mais: rode como `crm`, com `scp deploy/servidor.sh crm@IP_DO_SERVIDOR:` e `ssh -t crm@IP_DO_SERVIDOR 'sudo bash servidor.sh'`.

O script, que pode ser repetido sem estragar nada:

- Cria o usuário `crm` com a mesma chave do root, no grupo `sudo` e no grupo `docker` (quem está no grupo `docker` tem poder de root no servidor: só o `crm`).
- Desliga o login por senha e o login de root no SSH. O console da Hostinger continua disponível se a chave se perder.
- Firewall (ufw): só 22, 80 e 443 (TCP) e 443 (UDP, HTTP/3). Portas expostas pelo Docker passam por fora do ufw; por isso nenhum serviço além do `caddy` pode ter `ports:` no `compose.yml`.
- Atualizações de segurança automáticas, com reinício às 4h quando o kernel muda. Os contêineres voltam sozinhos (`restart: unless-stopped`).
- 2 GB de swap, Docker pelo repositório oficial, `rclone`, fuso `America/Sao_Paulo`.
- Pastas `/etc/crm-garcia` e `/var/backups/crm-garcia` (só o `crm` lê) e `/opt/crm-garcia/deploy`, e o atalho `crm` (2.3).

Confirme que `ssh crm@IP_DO_SERVIDOR` entra sem senha e que, lá dentro, `sudo -v` aceita a senha do `crm` e `docker ps` mostra uma lista vazia. `ssh root@IP_DO_SERVIDOR` passa a ser recusado.

### 1.2 DNS

Até dezembro de 2026, o DNS de `garciaimoveis.com.br` ficava na conta da Cloudflare do **Imobzi** (servidores `phoenix.ns.cloudflare.com` e `vern.ns.cloudflare.com` no Registro.br), junto com o site antigo, que passou a mostrar "Página suspensa" depois do fim da assinatura. Sem acesso a essa conta, o DNS passa para uma conta da Cloudflare da imobiliária:

1. Na Cloudflare da imobiliária, **Add a domain** com `garciaimoveis.com.br`. A Cloudflare copia os registros que encontra. Confira que vieram os 5 `MX` do Google e o TXT do SPF (`v=spf1 ...`): sem eles, o e-mail da imobiliária para. O TXT `hosting-site=imobzi-site-production` pode ser apagado.
2. Crie os registros do `crm` (etapa 1, abaixo) já nessa zona.
3. **Continue to activation**: a Cloudflare mostra dois servidores DNS novos. No Registro.br, em **DNS → Alterar servidores DNS**, troque os dois pelos novos e salve. **Não** use "Utilizar DNS do Registro.br". O DNSSEC está desligado no domínio (`dig +short DS garciaimoveis.com.br` vazio), então não há outro passo.
4. A troca vale em minutos ou algumas horas; a Cloudflare avisa por e-mail quando a zona fica **Active**. Conferir: `dig +short NS garciaimoveis.com.br` mostra os servidores novos. Mande um e-mail de fora para um endereço `@garciaimoveis.com.br` e confira que chega.

Até a etapa 2, `@` e `www` continuam apontando para o Imobzi e mostram o "Error 1000" da Cloudflare (registro com proxy apontando para um IP da própria Cloudflare): o site antigo já estava fora do ar. Em dezembro de 2026 a imobiliária preferiu a vitrine vazia a essa página e fez a etapa 2 antes da importação.

Todo registro que aponta para o servidor fica com **Proxy status: DNS only** (nuvem cinza), para o Caddy receber as conexões direto e obter os certificados sozinho. TTL `Auto` na Cloudflare vale 300 segundos.

Em duas etapas:

1. **Agora:** crie `A crm` com o IPv4 do servidor e `AAAA crm` com o IPv6 (no servidor, `ip -6 addr show scope global`: o endereço depois de `inet6`, sem o `/64`), os dois DNS only e TTL `Auto`. Nos registros `@` e `www` atuais, se estiverem DNS only com outro TTL, mude para `Auto`, para a troca da etapa 2 valer rápido; com nuvem laranja, não há o que mudar.
2. **Depois da importação dos dados reais** (M1-07) e do primeiro backup, ou antes, se a vitrine vazia for melhor que uma página de erro: troque `@` (A/AAAA) e `www` para o IP do servidor, DNS only, um registro de cada tipo (apague os outros). Quando `dig +short garciaimoveis.com.br` mostrar o IP do servidor, defina `VERIFICAR_SITE=sim` no ambiente `producao` do GitHub (2.2) para o workflow passar a conferir o site.

   A importação dos dados reais, em 17/12/2026, foi a entrada no ar do sistema. Desde então as migrações nunca perdem dados (regras no `AGENTS.md`, parágrafo **Live since**).

**Não altere** os registros de e-mail (MX, SPF, DKIM, DMARC) nem os de verificação do Google. Conferir: `dig +short crm.garciaimoveis.com.br`; se continuar vazio logo depois da troca, consulte direto um dos servidores novos (`dig +short crm.garciaimoveis.com.br @SERVIDOR_NOVO`): o provedor de internet guarda a resposta "não existe" por até 30 minutos. O Caddy só obtém o certificado de cada nome depois que ele aponta para o servidor; até a etapa 2, o log do Caddy mostra falhas para `garciaimoveis.com.br`, e isso é esperado.

## 2. Primeira implantação

### 2.1 Chave de implantação

O workflow entra no servidor com uma chave só dele. No seu computador:

```bash
ssh-keygen -t ed25519 -f crm-deploy -N "" -C "github-deploy"
ssh-copy-id -i crm-deploy.pub crm@IP_DO_SERVIDOR
ssh-keyscan -t ed25519 IP_DO_SERVIDOR          # confira com: ssh crm@IP 'cat /etc/ssh/ssh_host_ed25519_key.pub'
```

### 2.2 Ambiente `producao` no GitHub

Em **Settings → Environments → New environment**, crie `producao`. Em **Deployment branches**, deixe só `main`.

| Tipo | Nome | Valor |
| --- | --- | --- |
| Segredo | `SERVIDOR_SSH_CHAVE` | Conteúdo do arquivo `crm-deploy` (a chave privada). Apague o arquivo do computador depois. |
| Segredo | `SERVIDOR_SSH_KNOWN_HOSTS` | A linha do `ssh-keyscan`, conferida. |
| Variável | `SERVIDOR_IP` | IP do servidor. |
| Variável | `CRM_ORIGEM` | `https://crm.garciaimoveis.com.br` |
| Variável | `SITE_ORIGEM` | `https://garciaimoveis.com.br` (vira `NEXT_PUBLIC_SITE_URL`) |
| Segredo | `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY`, `NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID` | Chave de navegador restrita aos dois domínios, e o ID do mapa. Ficam fora dos logs, mas a chave vai no JavaScript do navegador: a proteção é a restrição por domínio no Google Cloud. |
| Segredo | `NEXT_PUBLIC_SENTRY_DSN` | Opcional. O DSN do projeto no Sentry (7.1). Sem ele, os erros não são relatados. |
| Variável | `VERIFICAR_SITE` | Deixe sem definir até o DNS do site apontar para o servidor (1.2, etapa 2); depois, `sim`. Sem ela, o workflow confere só o painel e deixa um aviso. |

Os valores `NEXT_PUBLIC_*` são embutidos na imagem do painel: mudar uma exige implantar de novo.

### 2.3 Arquivo de ambiente

No servidor, como `crm`:

```bash
# No seu computador: scp deploy/.env.example crm@IP_DO_SERVIDOR:/tmp/env.example
install -m 600 /tmp/env.example /etc/crm-garcia/producao.env && rm /tmp/env.example
openssl rand -hex 32    # use como DB_PASSWORD
openssl rand -hex 48    # use como JWT_SECRET
nano /etc/crm-garcia/producao.env
```

Preencha ao menos `ACME_EMAIL`, `DB_PASSWORD` e `JWT_SECRET`. O SMTP (senha de app de uma conta de usuário do Google Workspace, não de um grupo) pode vir depois: sem ele, "Esqueci minha senha" e os convites de novos usuários ficam indisponíveis; ao preencher, rode `crm up -d`. Guarde `DB_PASSWORD` e `JWT_SECRET` também no gerenciador de senhas da empresa. Sem os obrigatórios, o `docker compose` recusa iniciar e diz qual falta; API e painel recusam configuração insegura e explicam o motivo nos logs.

Para conferir os obrigatórios antes da primeira implantação, copie o `compose.yml` (o workflow o sobrescreve depois) e rode `crm config --quiet && echo OK`:

```bash
# No seu computador: scp deploy/compose.yml crm@IP_DO_SERVIDOR:/opt/crm-garcia/deploy/
crm config --quiet && echo OK
```

O atalho `crm`, criado pelo `servidor.sh` no `~/.bashrc`, equivale a:

```bash
docker compose --env-file /etc/crm-garcia/producao.env --env-file /etc/crm-garcia/versao.env -f /opt/crm-garcia/deploy/compose.yml
```

### 2.4 Implantar

Em **Actions → Deploy → Run workflow**, rode em `main`. O workflow constrói as imagens, copia `deploy/` para o servidor, entra no registro com um token que só vale durante a execução, sobe tudo com `up -d --wait` e confere o painel (e o site, com `VERIFICAR_SITE=sim`). Na primeira subida a API cria o esquema no banco vazio.

Antes de baixar as imagens, o workflow roda o backup (seção 8) e cancela a implantação se ele falhar. Só quando o banco ainda não tem tabelas (a primeira implantação num servidor novo) ele pula o backup e diz isso no log. Por isso, configure o backup (seção 8) antes da segunda implantação.

### 2.5 Primeiro administrador

```bash
crm exec -e ADMIN_NOME="Nome" -e ADMIN_EMAIL="email@exemplo.com" -e ADMIN_SENHA="senha-com-8-ou-mais" api bun run usuario:inicial
```

O comando só funciona com o banco sem usuários (a senha fica no histórico do shell; apague a linha depois). Os demais usuários são criados pelo painel, em **Administrador**.

### 2.6 Conferir

1. Abra `https://crm.garciaimoveis.com.br`: cadeado válido, tela de login.
2. Entre com o administrador; erre a senha uma vez e confira a mensagem; saia.
3. Cadastre um imóvel de teste, envie uma foto, gere um contrato em PDF, confira a foto na ficha e exclua o imóvel.
4. Configure o monitor (seção 7).
5. Configure o backup e confira o primeiro (seção 8). Só depois carregue dados reais (2.7) e mude o DNS do site.

### 2.7 Carga da produção: dados reais do Hermano (uma vez)

**Feita em 17/12/2026**, com o pacote de 26/11 (o de 17/12 só acrescentava um contato de teste): 87 imóveis, 1.254 fotos no servidor, 337 contatos.

A carga leva para a produção os imóveis, contatos e fotos da cópia do Hermano, **sem anonimizar**: a produção é o único lugar fora do seu computador onde esses dados podem ficar. Ela roda uma vez, sobre a produção ainda sem imóveis nem contatos, e recusa rodar de novo.

**A virada é num dia só.** A partir do momento em que o Hermano gera o pacote, ninguém mexe mais na cópia dele. No mesmo dia você roda as fases C a E, e a equipe passa a usar só a produção.

| Fase | Onde | Quando |
| --- | --- | --- |
| A. Pedir o pacote | mensagem ao Hermano | no dia (ou na véspera) |
| B. Preparar a produção | painel | antes da fase D |
| C. Preparar a carga | seu computador | quando o pacote chegar |
| D. Carregar | servidor (e o seu computador para enviar os arquivos) | logo depois da C |
| E. Conferir | painel, servidor e agente | logo depois da D |
| F. Limpar e mudar o DNS | seu computador e DNS | depois da conferência do agente |

**Até a conferência (fase E) dá para voltar atrás:** o backup do passo D1 restaura a produção vazia, e a carga roda de novo. Depois dela, qualquer correção é feita pelo painel ou por uma migração.

O que muda em relação à cópia:

- As fotos dos imóveis passam a ficar no servidor (volume `uploads`, prefixo `producao/`). Uma foto sem arquivo baixado continua no link do Imobzi.
- As fotos de contatos, que estavam dentro do banco, também vão para o volume `uploads`.
- As tabelas do cadastro público (ramo `Cadastro`, que nunca virou PR) ficam de fora.
- As contas da cópia entram inativas, e os registros continuam apontando para elas. As contas da produção são mantidas; uma conta da produção com o mesmo e-mail de uma conta da cópia fica com os registros dela (fase B).

#### Ensaio (opcional, a qualquer momento)

A fase C sozinha é um ensaio seguro: nada sai do seu computador. Rode-a com qualquer pacote, confira o resumo e depois apague o que ela gerou (`docker rm -f crm-copia-pg18` e `rm -rf ~/copia-hermano/producao`).

#### A. Pedir o pacote ao Hermano

Peça a ele um pacote **igual ao `.7z` de 26/11/2026**:

- `crm-imobzi.dump`: o despejo do banco, em formato custom, com `pg_dump` 18 e as opções `--no-owner --no-privileges`;
- `fotos/` e `manifesto-fotos.csv`, gerados do mesmo jeito que da outra vez;
- o `LEIA-ME.txt` com as contagens.

E combine com ele:

- **Parar de usar a cópia** a partir do momento em que gerar o pacote. O que for cadastrado nela depois se perde.
- **Não atualizar o código nem rodar migrações** na cópia. O script aceita a cópia na migração 0010, com qualquer parte das migrações 0011 a 0015 do ramo `Cadastro`, e recusa qualquer outra.
- **Avisar se enviou fotos pelo painel dele** depois de 26/11 (fotos que ficam na pasta de uploads, e não num link do Imobzi). O script não leva essas fotos e para sem gravar nada; nesse caso, avise o agente antes de continuar.
- **Dizer se algum cliente preencheu o formulário de cadastro** (um envio) desde 26/11. O cadastro público não vai para a produção agora: se houver envios, ele guarda os documentos anexos fora do CRM antes de gerar o pacote. Os contatos criados por esses envios vão normalmente.
- Enviar numa pasta privada, com a senha por outro canal, como da outra vez.

#### B. Preparar a produção (painel)

1. Confira que a produção está pronta: a 2.6 foi feita, e o backup está configurado e conferido (seção 8).
2. Confira que **não há imóveis nem contatos** na produção. Se sobrou um contato do teste da 2.6, exclua; senão a carga recusa e avisa.
3. Em **Administrador**, crie a conta de cada pessoa da cópia que continua na equipe, com o **mesmo e-mail** que ela tem na cópia. O Hermano: `hermanojneto@gmail.com`. Assim os registros dela ficam ligados à conta nova.

Contas que **não** precisam ser criadas: `voce@garciaimoveis.com.br` é uma conta de exemplo da cópia e fica inativa. A sua conta e a `garcia@garciaimoveis.com.br` não têm registros na cópia; podem ser criadas antes ou depois.

#### C. Preparar a carga (seu computador)

Precisa de Docker e do repositório em `dev`, com `bun install` feito. As pastas ficam fora do repositório.

1. Apague o que sobrou de um ensaio ou da cópia antiga, e extraia o pacote novo para `~/copia-hermano`:

   ```bash
   docker rm -f crm-copia-pg18; rm -rf ~/copia-hermano
   ```

2. Restaure a cópia num PostgreSQL 18 só local (se o `createdb` falhar, espere alguns segundos: o banco ainda está subindo):

   ```bash
   docker run -d --name crm-copia-pg18 -e POSTGRES_PASSWORD=copia-local -p 127.0.0.1:5442:5432 \
     -v ~/copia-hermano:/carga:ro postgres:18
   docker exec crm-copia-pg18 createdb -U postgres copia
   docker exec crm-copia-pg18 pg_restore --no-owner --no-privileges -U postgres -d copia /carga/crm-imobzi.dump
   ```

3. Gere a carga, a partir da raiz do repositório:

   ```bash
   cd apps/api
   COPIA_URL=postgresql://postgres:copia-local@127.0.0.1:5442/copia PASTA=~/copia-hermano \
   SAIDA=~/copia-hermano/producao bun scripts/copia-local/preparar-producao.ts
   ```

   Ele leva a cópia às migrações atuais, guarda as fotos e grava `carga.sql` e `fotos.tar` em `~/copia-hermano/producao`. **Guarde o resumo** que ele mostra:

   | Campo | O que é | Esperado |
   | --- | --- | --- |
   | `fotos` | fotos de imóveis que vão ficar no servidor | o número de fotos do `LEIA-ME.txt` |
   | `arquivos` | imagens distintas (uma imagem pode servir a mais de uma foto) | as imagens baixadas do `LEIA-ME.txt` |
   | `semArquivo` | fotos que continuam no link do Imobzi | 0 |
   | `fotosDeContatos` | fotos de contatos, que também vão para o servidor | 3 ou mais |
   | `contas` | contas da cópia, que entram inativas | 2 ou mais |

   Se o script parar com erro, nada foi gravado: mande a mensagem ao agente. Ele recusa uma cópia já preparada (volte ao passo 1), uma pasta de saída com arquivos ou um esquema inesperado.

#### D. Carregar (servidor)

1. **No servidor**, guarde o estado atual. É este backup que permite voltar atrás:

   ```bash
   sudo systemctl start crm-backup.service
   ls /var/backups/crm-garcia | tail -n 1    # anote o nome desta pasta
   ```

2. **No seu computador**, envie os dois arquivos:

   ```bash
   scp ~/copia-hermano/producao/carga.sql ~/copia-hermano/producao/fotos.tar crm@IP_DO_SERVIDOR:/tmp/
   ```

3. **No servidor**, pare o painel e a API, carregue o banco numa transação só, depois as fotos, suba tudo de novo e apague os arquivos:

   ```bash
   chmod 600 /tmp/carga.sql /tmp/fotos.tar
   crm stop web api
   crm exec -T db psql -U crm -d crm_imobiliario --single-transaction -v ON_ERROR_STOP=1 </tmp/carga.sql
   crm run --rm --no-deps -T --entrypoint tar api -C /dados/uploads -xf - </tmp/fotos.tar
   crm up -d --wait
   shred -u /tmp/carga.sql /tmp/fotos.tar
   ```

   O `psql` termina mostrando as contagens (imóveis, fotos, fotos no servidor, contatos e contas ativas): **copie essa saída.** Se ele parar com erro, nada mudou no banco: rode `crm up -d --wait`, não rode o resto e mande a mensagem ao agente.

#### E. Conferir

1. No painel, entre com a sua conta, abra alguns imóveis e veja as fotos; abra um contato com foto.
2. **No servidor**, rode outro backup e veja as contagens dele:

   ```bash
   sudo systemctl start crm-backup.service
   cat /var/backups/crm-garcia/$(ls /var/backups/crm-garcia | tail -n 1)/contagens.txt
   ```

3. Mande ao agente o resumo da fase C, a saída do `psql` (D3) e as contagens do backup (E2). Ele compara com a cópia.

**Se algo estiver errado**, ainda antes da conferência, no servidor: `deploy/restore.sh --substituir PASTA_DO_PASSO_D1` (8.5) devolve a produção vazia; corrija com o agente e volte à fase C.

#### F. Limpar e mudar o DNS

Depois da conferência do agente:

1. **No seu computador**, apague a cópia e o container. Guarde só o `.7z`.

   ```bash
   docker rm -f crm-copia-pg18; rm -rf ~/copia-hermano
   ```

2. Avise a equipe e o Hermano: a partir de agora, só a produção.
3. Se o DNS do site ainda não aponta para o servidor, mude-o (1.2, etapa 2).

## 3. Atualização regular

Cada push em `main` implanta sozinho (workflow **Deploy**), sempre com um backup antes (2.4): o mesmo do horário noturno, aqui e no Drive. Se a implantação cair no horário do backup noturno, ela falha com "outro backup em andamento"; rode o workflow de novo. Migrações novas rodam quando a API reinicia; se uma falhar, a API não sobe, o workflow falha e o motivo aparece em `crm logs api`.

Cada implantação fica registrada em `/opt/crm-garcia/implantacoes.log` (data e commit). `/etc/crm-garcia/versao.env` só muda quando todos os serviços sobem saudáveis.

Mudou só o arquivo de ambiente? `crm up -d` recria os serviços afetados. Mudou uma variável `NEXT_PUBLIC_*`? Ela é embutida na imagem: rode o workflow de novo.

## 4. Reverter para a versão anterior

```bash
tail -n 5 /opt/crm-garcia/implantacoes.log     # a penúltima linha é a versão anterior
```

Em **Actions → Deploy → Run workflow**, informe em `versao` o commit (SHA completo) dessa implantação. As imagens dele já estão no registro: o workflow não reconstrói, só copia os arquivos de `deploy/` daquela versão e sobe as imagens dela.

Migrações não são desfeitas. Se a versão revertida tinha aplicado uma migração, o código anterior passa a rodar sobre o schema novo; mudanças que só acrescentam colunas ou tabelas costumam funcionar. Se não funcionar, restaure o backup que o workflow fez antes da atualização (8.5).

## 5. Logs e situação

```bash
crm ps                               # estado e saúde (healthy) de cada serviço
crm logs -f --tail 100 api           # API (Ctrl+C para sair)
crm logs --since 1h web              # painel
crm logs caddy                       # certificados HTTPS e erros de proxy
crm logs db
crm exec db psql -U crm crm_imobiliario   # console do banco (\q para sair)
crm restart api                      # reinicia um serviço
```

O Caddy não grava log de acesso (os IPs dos clientes são dados pessoais). Falha de certificado aparece em `crm logs caddy`; a causa mais comum é DNS ainda não propagado ou portas 80/443 fechadas.

## 6. Parar e iniciar

```bash
crm stop            # para tudo; dados preservados
crm up -d --wait    # inicia de novo
```

`crm down` remove os contêineres, mas mantém os volumes. **Nunca** use `crm down -v`: apaga banco, fotos e certificados.

## 7. Monitor de disponibilidade

Serviço: **UptimeRobot**, plano gratuito (verificação a cada 5 minutos, alerta por e-mail). Crie a conta com o e-mail da imobiliária e adicione dois monitores do tipo HTTP(s):

| Nome           | URL                                                | O que detecta                       |
| -------------- | -------------------------------------------------- | ----------------------------------- |
| CRM painel     | `https://crm.garciaimoveis.com.br/login`           | Servidor, Caddy, certificado, painel |
| CRM API        | `https://crm.garciaimoveis.com.br/api/login/config` | API fora do ar (o painel responde 503) |
| Site           | `https://garciaimoveis.com.br/`                    | Site fora do ar ou certificado do domínio |

Alertas: e-mail do proprietário (garcia@garciaimoveis.com.br) e de quem mantém o sistema; o proprietário confirma a lista. Os termos atuais do UptimeRobot permitem uso comercial no plano gratuito; confira em [uptimerobot.com/terms](https://uptimerobot.com/terms) ao criar a conta. O certificado HTTPS é renovado pelo Caddy; se a renovação falhar, o Let's Encrypt avisa o `ACME_EMAIL`.

### 7.1 Erros e desempenho do painel e do site (Sentry)

Serviço: **Sentry**, plano gratuito Developer (5.000 erros e 5 milhões de spans por mês, um usuário). O painel e o site relatam os erros do servidor e do navegador e o desempenho de uma em cada dez páginas e requisições; a API não. Prévias e homologação (Vercel) nunca relatam.

1. Crie a conta em [sentry.io](https://sentry.io) e um projeto da plataforma **Next.js**. Em **Settings → Projects → (projeto) → Client Keys (DSN)**, copie o DSN.
2. No GitHub, ambiente `producao` (2.2), crie o segredo `NEXT_PUBLIC_SENTRY_DSN` com esse valor e implante de novo (3).
3. Em **Settings → Security & Privacy** do projeto, deixe ligados **Data Scrubber** e **Use Default Scrubbers**, e ligue **Prevent Storing of IP Addresses** (o Sentry anotaria o IP de quem acessou a página).

No Bun 1.5, o painel pode registrar ao iniciar o aviso `[Sentry] No diagnostics-channel injection detected`. Ele não impede os relatos: os erros e os rastros de páginas e requisições chegam (conferido em 23/12/2026).

Onde olhar: **Issues** no Sentry para os erros e **Explore → Traces** para o desempenho. Cada erro mostra a versão do CRM (`release`), que corresponde a uma seção do `CHANGELOG.md`, e a página em que aconteceu. Antes de sair do servidor ou do navegador, o relato perde CPF, CNPJ, telefone, e-mail, cookies, o que foi digitado em formulários, o token dos links de ficha e de redefinição de senha, o rótulo dos botões e o IP; os rastros perdem também a busca do endereço (`apps/web/lib/relatos-erro.ts`). Os dados de produção são reais (LGPD): nunca copie um relato do Sentry para uma issue do GitHub; descreva o erro em texto.

## 8. Backups

Toda noite, às 2h30 (horário de Brasília), o systemd roda `deploy/backup.sh` como o usuário `crm`. Cada backup é uma pasta `AAAA-MM-DD_HHMMSS` com:

| Arquivo         | Conteúdo                                                                         |
| --------------- | -------------------------------------------------------------------------------- |
| `banco.dump`    | Banco inteiro (`pg_dump -Fc`), conferido com `pg_restore --list` logo após gerar. |
| `uploads.tar`   | Volume `uploads` (fotos e documentos).                                           |
| `contagens.txt` | Imóveis, fotos, contatos, usuários e arquivos no momento do backup.              |
| `SHA256SUMS`    | Somas dos três arquivos; a restauração confere antes de usar.                    |

A pasta fica em `/var/backups/crm-garcia` e é copiada com `rclone` para a pasta `crm-garcia-backups` no Google Drive do proprietário. Ficam os 14 backups mais novos em cada lugar; os mais antigos são apagados só depois que a cópia do dia deu certo (no Drive, vão para a lixeira, esvaziada pelo Google em 30 dias). Qualquer falha encerra o script com erro e avisa o monitor (8.3).

Não entram no backup: `/etc/crm-garcia/producao.env`, `/etc/crm-garcia/backup.env` e a autorização do `rclone`. Guarde uma cópia dos dois arquivos no gerenciador de senhas da empresa.

### 8.1 Google Drive (uma vez)

Use a conta Google Workspace do **proprietário** (garcia@garciaimoveis.com.br): a pasta fica no "Meu Drive" dele, só ele a abre, e não deve ser compartilhada.

O servidor não tem navegador, então a autorização passa por duas máquinas: o `rclone config` no servidor mostra um comando `rclone authorize`; você o roda num computador com navegador, entra com a conta do proprietário e cola de volta no servidor o código que aparece.

**App próprio no Google Cloud (uma vez).** O app do Google que vem com o rclone é compartilhado por todos os seus usuários e esbarra no limite de autorizações (`Erro 403: rate_limit_exceeded`). Com a conta do proprietário, em [console.cloud.google.com](https://console.cloud.google.com):

1. **Novo projeto** `crm-garcia-backup`; em **APIs e serviços → Biblioteca**, ative a **Google Drive API**.
2. **Tela de consentimento OAuth** (ou **Google Auth Platform**): nome `CRM Garcia backup`, público **Interno** (só contas `@garciaimoveis.com.br`; sem verificação do Google e sem a autorização expirar em 7 dias). Em **Acesso a dados**, adicione o escopo `.../auth/drive.file`.
3. **Clientes → Criar cliente**, tipo **App para computador**, nome `rclone`. Guarde o ID e a chave secreta do cliente no gerenciador de senhas da empresa.

No servidor (o `servidor.sh` já instalou o rclone):

```bash
rclone config
```

Responda:

1. `n` (novo remoto), nome **`gdrive-crm`**, tipo **`drive`** (Google Drive).
2. `client_id` e `client_secret`: os do app próprio.
3. `scope`: escolha **`drive.file`** (o rclone só enxerga o que ele mesmo criou, não o resto do Drive).
4. `service_account_file`: em branco. "Edit advanced config?": `n`.
5. "Use web browser to automatically authenticate?": **`n`**. O rclone mostra um comando `rclone authorize "drive" "..."`, que já leva o app próprio.
6. Num computador com navegador, instale o rclone (no Ubuntu ou WSL, `sudo apt install -y rclone`; outros sistemas: [rclone.org/downloads](https://rclone.org/downloads/)) e rode esse comando inteiro. No WSL, abra no navegador do Windows o link `http://127.0.0.1:53682/...` que ele mostra. Entre com a conta do proprietário, autorize e cole no servidor o código entre `--->` e `<---End paste`.
7. "Configure this as a Shared Drive?": `n`. Confirme com `y` e saia com `q`.

Se o Google recusar com "app bloqueado", o administrador do Workspace precisa liberar o rclone em Admin → Segurança → Controles de API. Depois:

```bash
rclone mkdir gdrive-crm:crm-garcia-backups
rclone lsd gdrive-crm:                     # deve listar crm-garcia-backups
```

A autorização fica em `~/.config/rclone/rclone.conf` do usuário `crm` (dá acesso à pasta; não copie para fora do servidor). Se o proprietário trocar a senha ou revogar o acesso, refaça: `rclone config reconnect gdrive-crm:`.

### 8.2 Configurar e agendar

```bash
sudo install -d -m 700 -o crm -g crm /var/backups/crm-garcia
install -m 600 /dev/null /etc/crm-garcia/backup.env
nano /etc/crm-garcia/backup.env
```

Conteúdo (a URL do monitor vem da seção 8.3):

```bash
BACKUP_REMOTO=gdrive-crm:crm-garcia-backups
BACKUP_AVISO_URL=https://hc-ping.com/COLE-O-CODIGO-DO-MONITOR
# Opcionais: BACKUP_DIR=/var/backups/crm-garcia  BACKUP_MANTER=14
```

Instale o agendamento e rode o primeiro backup na hora:

```bash
sudo cp /opt/crm-garcia/deploy/crm-backup.service /opt/crm-garcia/deploy/crm-backup.timer /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl start crm-backup.service     # primeiro backup; espera terminar
systemctl status crm-backup.service         # deve dizer "status=0/SUCCESS"
sudo systemctl enable --now crm-backup.timer
systemctl list-timers crm-backup.timer      # próxima execução
```

Se os arquivos `crm-backup.*` mudarem no repositório, repita o `cp` e o `daemon-reload`.

### 8.3 Aviso de falha

Serviço: **Healthchecks.io**, plano gratuito. O backup avisa o monitor a cada execução: sucesso pinga a URL, falha pinga `URL/fail`. O monitor manda e-mail na hora em caso de falha, e também se nenhum aviso chegar no prazo (servidor desligado, timer parado). O monitor de "heartbeat" do UptimeRobot (seção 7) não faz parte do plano gratuito, por isso este serviço à parte; confira ao criar.

1. Crie a conta em [healthchecks.io](https://healthchecks.io) com o e-mail da imobiliária.
2. Adicione um check "CRM backup": **Schedule** cron `30 2 * * *`, fuso `America/Sao_Paulo`, **Grace time** 2 horas.
3. Em **Integrations**, deixe o e-mail do proprietário e o de quem mantém o sistema.
4. Copie a URL de ping (`https://hc-ping.com/...`) para `BACKUP_AVISO_URL` em `/etc/crm-garcia/backup.env`.
5. Teste: `sudo systemctl start crm-backup.service` e confira que o check ficou verde.

### 8.4 Conferir o último backup

```bash
systemctl list-timers crm-backup.timer              # última e próxima execução
systemctl status crm-backup.service                 # resultado da última
journalctl -u crm-backup.service -n 40 --no-pager   # mensagens da última
ls -l /var/backups/crm-garcia                       # 14 pastas, a mais nova de hoje
cat /var/backups/crm-garcia/$(ls /var/backups/crm-garcia | tail -n 1)/contagens.txt
rclone lsd gdrive-crm:crm-garcia-backups            # as mesmas pastas no Drive
df -h /                                             # espaço livre no servidor
```

Para rodar um backup fora do horário (antes de uma atualização, por exemplo): `sudo systemctl start crm-backup.service`. Rode sempre pelo systemd, que fixa o horário de Brasília nos nomes das pastas.

### 8.5 Restaurar

`deploy/restore.sh` restaura um backup no banco e no volume de uploads da pilha e no fim compara as contagens com as de `contagens.txt`:

```bash
cd /opt/crm-garcia
deploy/restore.sh ultimo                  # o mais novo
deploy/restore.sh 2026-10-12              # o mais novo daquele dia
deploy/restore.sh 2026-10-12_023412       # um backup exato
deploy/restore.sh /caminho/da/pasta       # uma pasta copiada à mão
```

O backup é procurado em `/var/backups/crm-garcia` e, se não estiver lá, baixado do Drive. O script para o painel e a API, restaura e sobe tudo de novo. Ele **se recusa** a restaurar sobre um banco com tabelas ou um volume de uploads com arquivos.

- **Servidor novo** (o antigo se perdeu): faça as seções 1, 2.1 a 2.3 (pode gerar segredos novos; troque `SERVIDOR_IP` e `SERVIDOR_SSH_KNOWN_HOSTS` no GitHub), 8.1 e 8.2 **sem** o `start` e o `enable`, rode o workflow **Deploy** com a `versao` em uso no último backup bom e depois `/opt/crm-garcia/deploy/restore.sh --substituir ultimo` (o workflow já criou o esquema vazio). **Não** rode `usuario:inicial`: o backup já tem o schema e os usuários. Confira o painel e só então ative o timer (`sudo systemctl enable --now crm-backup.timer`).
- **Mesmo servidor, dados estragados:** primeiro guarde o estado atual (`sudo systemctl start crm-backup.service`); depois `deploy/restore.sh --substituir 2026-10-12`. O `--substituir` **apaga** o banco e os uploads atuais antes de restaurar.

O fim da saída mostra as contagens restauradas. Se diferirem das gravadas no backup, o script avisa e sai com erro (pode acontecer se alguém gravou dados durante o backup; confira no painel). As sessões abertas continuam válidas só se o `JWT_SECRET` for o mesmo; com segredo novo, todos entram de novo.

### 8.6 Registro de ensaios

Uma restauração por trimestre, numa pilha local ou num servidor de teste, nunca sobre a produção.

| Data       | Onde                                      | Resultado |
| ---------- | ----------------------------------------- | --------- |
| 2026-10-13 | Local (WSL2), duas pilhas do `compose.yml` com projetos `crm-backup-local` (origem) e `crm-backup-restore` (destino vazio); rclone 1.71.1 com uma pasta local como remoto. | **OK.** Origem semeada pelo painel (HTTPS via Caddy): 40 imóveis, 71 fotos, 80 contatos, 3 usuários, 71 arquivos. `backup.sh` gerou e copiou o backup; `restore.sh 2026-10-13` no destino vazio baixou do "remoto" e restaurou com as mesmas contagens. SHA-256 dos 71 arquivos igual nas duas pilhas; uma foto baixada pelo painel de cada pilha idêntica (`cmp`); login do administrador restaurado funcionou. Também conferidos: recusa sem `--substituir` (código 1), `--substituir` (contagens iguais), retenção (17 pastas → 14 aqui e no remoto, `.parcial` removida) e falha com remoto inválido (código 1, ping em `/fail`). |
| 2026-12-15 | Sessão do Claude (Linux, Docker 29.10), `compose.yml` desta versão com imagens construídas localmente (API sem LibreOffice: o repositório do Debian estava bloqueado na sessão), projetos `crm-prod-local` (origem) e `crm-restore-local` (destino vazio); rclone 1.60 com uma pasta local como remoto. | **OK.** Origem semeada pelo painel (HTTPS via Caddy, `bun run db:seed`): 40 imóveis, 77 fotos, 80 contatos, 3 usuários, 77 arquivos. `backup.sh` gerou e copiou; `restore.sh ultimo` no destino vazio baixou do "remoto" e restaurou com as mesmas contagens. Caddy: painel e `/api` no domínio do CRM; vitrine na raiz do domínio do site, `/site/*` e logo servidos; `/login` e `/api` no site redirecionam ao CRM; `www` redireciona ao domínio sem `www`. |
| 2026-12-29 | Local (WSL2), **backup real da produção** (2026-12-29_023331) baixado do Drive, projeto `crm-drill` só em `127.0.0.1`, sem SMTP nem chaves externas; imagens da 0.11.0 construídas da tag. | **OK.** `restore.sh ultimo` em 59 s, contagens iguais às do backup: 87 imóveis, 1255 fotos, 337 contatos, 4 usuários, 1096 arquivos. Ensaio das migrações 0020 e 0021: a API nova aplicou as duas ao iniciar (28 s até tudo ficar saudável) e as 37 tabelas mantiveram o número de linhas. A produção ainda não tinha solicitações; numa segunda cópia com seis de exemplo, as decididas ficaram como vistas, as pendentes não, e o conteúdo das tabelas não mudou. Banco, imagens e backup baixado apagados no fim. |

## 9. Testar a pilha localmente

Para conferir mudanças nestes arquivos sem servidor, use um nome local (o Caddy usa a própria autoridade de certificação para `*.localhost`), outras portas e outro nome de projeto, para não tocar no banco de desenvolvimento:

```bash
cat > /tmp/crm-local.env <<EOF
CRM_DOMINIO=crm.localhost
CRM_ORIGEM=https://crm.localhost:8443
SITE_DOMINIO=site.localhost
CRM_PORTA_HTTP=8080
CRM_PORTA_HTTPS=8443
ACME_EMAIL=teste@example.com
DB_PASSWORD=$(openssl rand -hex 16)
JWT_SECRET=$(openssl rand -hex 48)
EOF
printf 'CRM_VERSAO=local\nCRM_IMAGEM=crm-garcia/local\n' > /tmp/crm-versao.env
alias crm-local='docker compose -p crm-prod-local --env-file /tmp/crm-local.env --env-file /tmp/crm-versao.env -f deploy/compose.yml -f deploy/compose.build.yml'
crm-local build
crm-local up -d --wait
crm-local exec -e ADMIN_NOME="Admin" -e ADMIN_EMAIL=admin@example.com -e ADMIN_SENHA=senha-local-123 api bun run usuario:inicial
```

Abra `https://crm.localhost:8443` e o site em `https://site.localhost:8443` (o navegador alerta sobre o certificado local; para confiar, importe o arquivo de `crm-local cp caddy:/data/caddy/pki/authorities/local/root.crt .`). Ao terminar: `crm-local down -v` (apaga só os volumes deste projeto local).

Para ensaiar backup e restauração nessa pilha, aponte os scripts para ela e use uma pasta local como "remoto" (o rclone aceita um caminho no lugar de `remoto:pasta`):

```bash
cat > /tmp/crm-local-backup.env <<EOF
CRM_ENV_FILE=/tmp/crm-local.env:/tmp/crm-versao.env
CRM_PROJETO=crm-prod-local
BACKUP_DIR=/tmp/crm-local-backups
BACKUP_REMOTO=/tmp/crm-local-remoto
EOF
CRM_BACKUP_CONFIG=/tmp/crm-local-backup.env deploy/backup.sh
```

Restaure numa segunda pilha (outro `-p`, outras portas e outro `CRM_BACKUP_CONFIG` com `CRM_PROJETO` e `CRM_ENV_FILE` dela) com `deploy/restore.sh ultimo`.

Para ensaiar com um **backup real**:

1. Baixe a pasta do backup do Drive para fora do repositório e extraia-a em `BACKUP_DIR`, com `umask 077`. Deixe `BACKUP_REMOTO` vazio.
2. Use `CRM_PORTA_HTTP=127.0.0.1:8080` e `CRM_PORTA_HTTPS=127.0.0.1:8443`, para a pilha não ficar visível na rede, e não configure SMTP nem chaves externas.
3. As imagens do GHCR pedem login. Sem ele, construa-as da tag em produção (`git worktree add --detach PASTA vX.Y.Z` e o `build` acima).
4. Para ensaiar uma migração, construa a versão nova com outro `CRM_VERSAO` e rode `up -d --wait` sobre a pilha restaurada: a API aplica as migrações ao iniciar. Compare as contagens de todas as tabelas antes e depois.
5. No fim, `down -v`, e apague a cópia extraída e o arquivo baixado.

### Cache de contratos PDF

O compose mantém `contratos_pdf:/dados/contratos-pdf` como volume privado da API. Não publique essa pasta pelo Caddy ou pelo painel. O cache é descartável, limitado a 256 MiB e expira após sete dias; os originais e dados dos contratos permanecem no banco. Não precisa incluir esse volume nos backups. A primeira conversão usa LibreOffice; pedidos repetidos reaproveitam o conteúdo mesmo após reiniciar a API. Ao atualizar fontes ou LibreOffice, esvazie apenas esse cache para refazer os PDFs.
