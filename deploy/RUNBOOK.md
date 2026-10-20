# Operação do CRM Garcia em produção

Roteiro para publicar e manter o painel em `https://crm.garciaimoveis.com.br` numa VM gratuita da Oracle Cloud (Always Free), conforme a decisão D1 de `docs/plan/README.md`. Comandos para Ubuntu 24.04 LTS.

## Como funciona

```text
navegador ──HTTPS──> caddy (80/443) ──> web (painel Next, :3000) ──> api (Express, :3000) ──> db (PostgreSQL 16)
```

| Arquivo                 | Função                                                                               |
| ----------------------- | ------------------------------------------------------------------------------------ |
| `deploy/compose.yml`    | Os quatro serviços, volumes, redes e verificações de saúde.                          |
| `deploy/api.Dockerfile` | Imagem da API. Ao iniciar, aplica as migrações pendentes (`db:migrate`) e só então sobe. |
| `deploy/web.Dockerfile` | Imagem do painel (saída standalone do Next).                                          |
| `deploy/Caddyfile`      | HTTPS automático (Let's Encrypt) e repasse ao painel com o IP real do cliente.        |
| `deploy/.env.example`   | Modelo do arquivo de ambiente do servidor.                                            |
| `deploy/backup.sh`, `deploy/restore.sh` | Backup noturno para o Google Drive e restauração (seção 8).          |
| `deploy/crm-backup.service`, `.timer`   | Agendamento do backup no systemd (todo dia às 2h30, horário de Brasília). |

- **Só o Caddy publica portas** (80 e 443). Banco, API e painel ficam numa rede interna do Docker; o Caddy alcança apenas o painel.
- **Dados em volumes nomeados:** `pgdata` (banco), `uploads` (fotos e documentos), `caddy_data` (certificados). `docker compose down` preserva os volumes; **nunca** use `down -v` em produção.
- **Segredos** num único arquivo fora do repositório: `/etc/crm-garcia/producao.env`.
- Logs de cada contêiner limitados a 5 arquivos de 10 MB.
- **Backups:** banco e fotos toda noite, 14 cópias no servidor e 14 no Google Drive da imobiliária (seção 8). **Não carregue dados reais antes do primeiro backup bem-sucedido no servidor** (seção 8.4).

## 1. Preparar o servidor (uma vez)

Servidor: VM Arm (Ampere A1) gratuita da Oracle Cloud, região São Paulo, Ubuntu 24.04 LTS. As imagens usadas (`oven/bun`, `postgres`, `caddy`) existem para Arm; nada muda na pilha.

### 1.0 Criar a VM na Oracle Cloud (grátis)

1. Crie a conta em <https://signup.cloud.oracle.com>. Escolha **Brazil East (São Paulo)** como região inicial: os recursos gratuitos só existem na região inicial, e ela não pode ser trocada depois. O cartão é pedido só para verificação; nada é cobrado dentro do limite gratuito.
2. **Compute → Instances → Create instance:** imagem **Canonical Ubuntu 24.04**, shape **VM.Standard.A1.Flex** com **2 OCPU e 12 GB** (cabe no limite gratuito), disco de boot de 100 GB (o gratuito vai até 200 GB). Em _Add SSH keys_, cole a sua chave pública. Se aparecer _Out of capacity_, tente outro _availability domain_ ou de novo mais tarde.
3. **Networking → Virtual cloud networks → (a VCN criada) → Security lists → Default:** adicione regras de entrada para TCP 80, TCP 443 e UDP 443 a partir de `0.0.0.0/0`.
4. A imagem Ubuntu da Oracle traz regras de `iptables` próprias que bloqueiam tudo além do 22. Remova-as antes de usar o ufw (1.2): `sudo apt purge -y netfilter-persistent iptables-persistent && sudo reboot`.
5. **Instâncias gratuitas ociosas podem ser recuperadas pela Oracle** (uso de CPU, rede e memória muito baixo por 7 dias). Para evitar isso sem custo, converta a conta para **Pay As You Go** (Billing → Upgrade): os recursos Always Free continuam gratuitos. Configure um alerta de orçamento de R$ 1 em **Billing → Budgets** para saber de qualquer cobrança.

O usuário inicial da imagem é `ubuntu` (com sudo), não root: nos comandos de 1.1, use `sudo` antes de cada linha.

### 1.1 Usuário e acesso só por chave SSH

No seu computador, se ainda não tiver uma chave: `ssh-keygen -t ed25519`. Depois, no servidor como root:

```bash
adduser --disabled-password --gecos "" crm
usermod -aG sudo crm
passwd crm                      # senha usada só para sudo; o SSH não aceitará senha
install -d -m 700 -o crm -g crm /home/crm/.ssh
# Cole a sua chave pública (conteúdo de ~/.ssh/id_ed25519.pub do seu computador):
nano /home/crm/.ssh/authorized_keys
chown crm:crm /home/crm/.ssh/authorized_keys && chmod 600 /home/crm/.ssh/authorized_keys
```

Abra **outro** terminal e confirme que `ssh crm@IP_DO_SERVIDOR` entra sem senha. Só então desligue senha e login de root:

```bash
sudo tee /etc/ssh/sshd_config.d/99-crm.conf >/dev/null <<'EOF'
PasswordAuthentication no
KbdInteractiveAuthentication no
PermitRootLogin no
EOF
sudo sshd -t && sudo systemctl reload ssh
```

### 1.2 Firewall (22, 80 e 443)

```bash
sudo ufw default deny incoming
sudo ufw default allow outgoing
sudo ufw allow 22/tcp
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw allow 443/udp           # HTTP/3
sudo ufw enable
sudo ufw status verbose
```

Atenção: portas publicadas pelo Docker passam por fora do ufw. Por isso nenhum serviço além do `caddy` pode ter `ports:` no `compose.yml`.

### 1.3 Atualizações de segurança automáticas

```bash
sudo apt update && sudo apt full-upgrade -y
sudo apt install -y unattended-upgrades
sudo dpkg-reconfigure -plow unattended-upgrades     # responda "Sim"
sudo tee /etc/apt/apt.conf.d/52crm-reinicio >/dev/null <<'EOF'
Unattended-Upgrade::Automatic-Reboot "true";
Unattended-Upgrade::Automatic-Reboot-Time "04:00";
EOF
```

Atualizações do kernel reiniciam o servidor às 4h quando necessário; os contêineres voltam sozinhos (`restart: unless-stopped`). Conferir: `sudo unattended-upgrade --dry-run --debug | tail`.

### 1.4 Memória de troca (swap)

O build do painel usa bastante memória. Em servidores de 4 GB, crie 2 GB de swap:

```bash
sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile
sudo mkswap /swapfile && sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
```

### 1.5 Docker

Instalação pelo repositório oficial ([docs.docker.com/engine/install/ubuntu](https://docs.docker.com/engine/install/ubuntu/)):

```bash
sudo apt install -y ca-certificates curl git
sudo install -m 0755 -d /etc/apt/keyrings
sudo curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo "$VERSION_CODENAME") stable" \
  | sudo tee /etc/apt/sources.list.d/docker.list >/dev/null
sudo apt update
sudo apt install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
sudo usermod -aG docker crm
```

Saia e entre de novo no SSH para o grupo valer; `docker compose version` deve responder. (Quem está no grupo `docker` tem poder de root no servidor: só o usuário `crm`.)

### 1.6 DNS

No painel onde o DNS de `garciaimoveis.com.br` é administrado (confira os servidores DNS no Registro.br), crie:

| Tipo | Nome  | Valor            | TTL  |
| ---- | ----- | ---------------- | ---- |
| A    | `crm` | IP do servidor   | 3600 |

Se o servidor tiver IPv6, crie também `AAAA crm` com o IPv6. **Não altere** os registros de e-mail (MX, SPF, DKIM, DMARC) nem os do site atual. Conferir: `dig +short crm.garciaimoveis.com.br` deve mostrar o IP do servidor. O Caddy só obtém o certificado depois que o nome aponta para o servidor e as portas 80/443 estão abertas.

## 2. Primeira publicação

### 2.1 Código

O repositório é privado. Crie uma chave de implantação (somente leitura) no servidor:

```bash
ssh-keygen -t ed25519 -f ~/.ssh/github_crm -N "" -C "crm-servidor"
cat ~/.ssh/github_crm.pub
```

No GitHub, em `Hermano-Neto/crm-garcia` → Settings → Deploy keys → Add deploy key, cole a chave pública **sem** marcar "Allow write access". Depois:

```bash
cat >> ~/.ssh/config <<'EOF'
Host github.com
  IdentityFile ~/.ssh/github_crm
  IdentitiesOnly yes
EOF
sudo install -d -o crm -g crm /opt/crm-garcia
git clone git@github.com:Hermano-Neto/crm-garcia.git /opt/crm-garcia
cd /opt/crm-garcia && git switch main
```

### 2.2 Arquivo de ambiente

```bash
sudo install -d -m 700 -o crm -g crm /etc/crm-garcia
install -m 600 /opt/crm-garcia/deploy/.env.example /etc/crm-garcia/producao.env
openssl rand -hex 32    # use como DB_PASSWORD
openssl rand -hex 48    # use como JWT_SECRET
nano /etc/crm-garcia/producao.env
```

Preencha ao menos `ACME_EMAIL`, `DB_PASSWORD`, `JWT_SECRET` e o SMTP (senha de app do Google Workspace). Guarde `DB_PASSWORD` e `JWT_SECRET` também no gerenciador de senhas da empresa. Sem os obrigatórios, o `docker compose` recusa iniciar e diz qual falta; API e painel recusam configuração insegura e explicam o motivo nos logs.

### 2.3 Atalho

Todos os comandos abaixo usam este atalho. Adicione-o ao `~/.bashrc` do usuário `crm`:

```bash
echo "alias crm='docker compose --env-file /etc/crm-garcia/producao.env -f /opt/crm-garcia/deploy/compose.yml'" >> ~/.bashrc
source ~/.bashrc
```

### 2.4 Construir, inicializar o banco (uma única vez) e subir

```bash
cd /opt/crm-garcia
crm build                                   # alguns minutos
crm run --rm api bun run db:init            # SOMENTE agora, com o banco vazio
crm up -d --wait
crm ps
```

`db:init` cria o schema e aplica todas as migrações. Ele se recusa a rodar num banco já inicializado; **nunca** o use depois da primeira vez. Daqui em diante, cada início da API aplica sozinho as migrações novas (`db:migrate`).

### 2.5 Primeiro administrador

```bash
crm exec -e ADMIN_NOME="Nome" -e ADMIN_EMAIL="email@exemplo.com" -e ADMIN_SENHA="senha-com-8-ou-mais" api bun run usuario:inicial
```

O comando lê nome, e-mail e senha das variáveis `ADMIN_NOME`, `ADMIN_EMAIL` e `ADMIN_SENHA` (a senha fica no histórico do shell; apague a linha depois) e só funciona com o banco sem usuários. Os demais usuários são criados pelo painel, em **Administrador**.

### 2.6 Conferir

1. Abra `https://crm.garciaimoveis.com.br`: cadeado válido, tela de login.
2. Entre com o administrador; erre a senha uma vez e confira a mensagem; saia.
3. Cadastre um imóvel de teste, envie uma foto, confira a foto na ficha e exclua o imóvel.
4. Configure o monitor (seção 7).
5. Configure o backup e confira o primeiro (seção 8). Só depois carregue dados reais.

## 3. Atualização regular

```bash
cd /opt/crm-garcia
git rev-parse --short HEAD >> ~/publicacoes.log   # versão atual, para reverter
git pull --ff-only
crm up -d --build --wait
crm ps
docker image prune -f                             # remove imagens antigas sem uso
```

O `up --build` constrói as imagens novas antes de trocar os contêineres; o painel fica fora do ar por alguns segundos. Migrações novas rodam quando a API reinicia; se uma falhar, a API não sobe e o motivo aparece em `crm logs api`. Antes de uma atualização com migração, faça um backup: `sudo systemctl start crm-backup.service` (seção 8.4).

Mudou só o arquivo de ambiente? `crm up -d` recria os serviços afetados. Mudou uma variável `NEXT_PUBLIC_*`? Ela é embutida no build: `crm up -d --build`.

## 4. Reverter para a versão anterior

```bash
cd /opt/crm-garcia
tail -n 5 ~/publicacoes.log          # a última linha é a versão anterior à atualização
git switch --detach <commit>
crm up -d --build --wait
```

Para voltar ao fluxo normal depois da correção: `git switch main && git pull --ff-only` e a atualização regular.

Migrações não são desfeitas. Se a versão revertida tinha aplicado uma migração, o código anterior passa a rodar sobre o schema novo; mudanças que só acrescentam colunas ou tabelas costumam funcionar. Se não funcionar, restaure o backup feito antes da atualização.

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

Alertas: e-mail do proprietário (garcia@garciaimoveis.com.br) e de quem mantém o sistema; o proprietário confirma a lista. Os termos atuais do UptimeRobot permitem uso comercial no plano gratuito; confira em [uptimerobot.com/terms](https://uptimerobot.com/terms) ao criar a conta. O certificado HTTPS é renovado pelo Caddy; se a renovação falhar, o Let's Encrypt avisa o `ACME_EMAIL`.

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

Use a conta Google Workspace do **proprietário** (garcia@garciaimoveis.com.br, a confirmar com ele): a pasta fica no "Meu Drive" dele, só ele a abre, e não deve ser compartilhada. No servidor:

```bash
sudo apt install -y rclone
rclone config
```

Responda:

1. `n` (novo remoto), nome **`gdrive-crm`**, tipo **`drive`** (Google Drive).
2. `client_id` e `client_secret`: deixe em branco (Enter).
3. `scope`: escolha **`drive.file`** (o rclone só enxerga o que ele mesmo criou, não o resto do Drive).
4. `service_account_file`: em branco. "Edit advanced config?": `n`.
5. "Use web browser to automatically authenticate?": **`n`** (o servidor não tem navegador). O rclone mostra um comando `rclone authorize "drive" "..."`.
6. Num computador com navegador, instale o rclone ([rclone.org/downloads](https://rclone.org/downloads/)), rode esse comando, entre com a conta do proprietário e autorize. Copie o código que aparece no terminal e cole no servidor.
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

- **Servidor novo** (o antigo se perdeu): faça as seções 1, 2.1 a 2.3 (pode gerar segredos novos), 8.1 e 8.2 **sem** o `start` e o `enable`, depois `crm build` e `deploy/restore.sh ultimo`. **Não** rode `db:init` nem `usuario:inicial`: o backup já tem o schema e os usuários. Confira o painel e só então ative o timer (`sudo systemctl enable --now crm-backup.timer`).
- **Mesmo servidor, dados estragados:** primeiro guarde o estado atual (`sudo systemctl start crm-backup.service`); depois `deploy/restore.sh --substituir 2026-10-12`. O `--substituir` **apaga** o banco e os uploads atuais antes de restaurar.

O fim da saída mostra as contagens restauradas. Se diferirem das gravadas no backup, o script avisa e sai com erro (pode acontecer se alguém gravou dados durante o backup; confira no painel). As sessões abertas continuam válidas só se o `JWT_SECRET` for o mesmo; com segredo novo, todos entram de novo.

### 8.6 Registro de ensaios

Uma restauração por trimestre, numa pilha local ou num servidor de teste, nunca sobre a produção.

| Data       | Onde                                      | Resultado |
| ---------- | ----------------------------------------- | --------- |
| 2026-10-13 | Local (WSL2), duas pilhas do `compose.yml` com projetos `crm-backup-local` (origem) e `crm-backup-restore` (destino vazio); rclone 1.71.1 com uma pasta local como remoto. | **OK.** Origem semeada pelo painel (HTTPS via Caddy): 40 imóveis, 71 fotos, 80 contatos, 3 usuários, 71 arquivos. `backup.sh` gerou e copiou o backup; `restore.sh 2026-10-13` no destino vazio baixou do "remoto" e restaurou com as mesmas contagens. SHA-256 dos 71 arquivos igual nas duas pilhas; uma foto baixada pelo painel de cada pilha idêntica (`cmp`); login do administrador restaurado funcionou. Também conferidos: recusa sem `--substituir` (código 1), `--substituir` (contagens iguais), retenção (17 pastas → 14 aqui e no remoto, `.parcial` removida) e falha com remoto inválido (código 1, ping em `/fail`). |

## 9. Testar a pilha localmente

Para conferir mudanças nestes arquivos sem servidor, use um nome local (o Caddy usa a própria autoridade de certificação para `*.localhost`), outras portas e outro nome de projeto, para não tocar no banco de desenvolvimento:

```bash
cat > /tmp/crm-local.env <<EOF
CRM_DOMINIO=crm.localhost
CRM_ORIGEM=https://crm.localhost:8443
CRM_PORTA_HTTP=8080
CRM_PORTA_HTTPS=8443
ACME_EMAIL=teste@example.com
DB_PASSWORD=$(openssl rand -hex 16)
JWT_SECRET=$(openssl rand -hex 48)
EOF
alias crm-local='docker compose -p crm-prod-local --env-file /tmp/crm-local.env -f deploy/compose.yml'
crm-local build
crm-local run --rm api bun run db:init
crm-local up -d --wait
crm-local exec -e ADMIN_NOME="Admin" -e ADMIN_EMAIL=admin@example.com -e ADMIN_SENHA=senha-local-123 api bun run usuario:inicial
```

Abra `https://crm.localhost:8443` (o navegador alerta sobre o certificado local; para confiar, importe o arquivo de `crm-local cp caddy:/data/caddy/pki/authorities/local/root.crt .`). Ao terminar: `crm-local down -v` (apaga só os volumes deste projeto local).

Para ensaiar backup e restauração nessa pilha, aponte os scripts para ela e use uma pasta local como "remoto" (o rclone aceita um caminho no lugar de `remoto:pasta`):

```bash
cat > /tmp/crm-local-backup.env <<EOF
CRM_ENV_FILE=/tmp/crm-local.env
CRM_PROJETO=crm-prod-local
BACKUP_DIR=/tmp/crm-local-backups
BACKUP_REMOTO=/tmp/crm-local-remoto
EOF
CRM_BACKUP_CONFIG=/tmp/crm-local-backup.env deploy/backup.sh
```

Restaure numa segunda pilha (outro `-p`, outras portas e outro `CRM_BACKUP_CONFIG` com `CRM_PROJETO` e `CRM_ENV_FILE` dela) com `deploy/restore.sh ultimo`, sem `db:init`.


### Cache de contratos PDF

O compose mantém `contratos_pdf:/dados/contratos-pdf` como volume privado da API. Não publique essa pasta pelo Caddy ou pelo painel. O cache é descartável, limitado a 256 MiB e expira após sete dias; os originais e dados dos contratos permanecem no banco. Não precisa incluir esse volume nos backups. A primeira conversão usa LibreOffice; pedidos repetidos reaproveitam o conteúdo mesmo após reiniciar a API. Ao atualizar fontes ou LibreOffice, esvazie apenas esse cache para refazer os PDFs.
