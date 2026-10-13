# Operação do CRM Garcia em produção

Roteiro para publicar e manter o painel em `https://crm.garciaimoveis.com.br` num servidor próprio (VPS), conforme a decisão D1 de `docs/plan/README.md`. Comandos para Ubuntu 24.04 LTS.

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

- **Só o Caddy publica portas** (80 e 443). Banco, API e painel ficam numa rede interna do Docker; o Caddy alcança apenas o painel.
- **Dados em volumes nomeados:** `pgdata` (banco), `uploads` (fotos e documentos), `caddy_data` (certificados). `docker compose down` preserva os volumes; **nunca** use `down -v` em produção.
- **Segredos** num único arquivo fora do repositório: `/etc/crm-garcia/producao.env`.
- Logs de cada contêiner limitados a 5 arquivos de 10 MB.
- **Backups:** ainda não configurados (fatia M1-05). Não carregue dados reais antes disso.

## 1. Preparar o servidor (uma vez)

Servidor recomendado: 2 vCPU, 4 GB de RAM, região São Paulo, Ubuntu 24.04 LTS. Você precisa do IP e do acesso inicial (root ou usuário com sudo) fornecido pela hospedagem.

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
crm exec api bun run usuario:inicial
```

O comando pergunta nome, e-mail e senha (a senha não aparece na tela) e só funciona com o banco sem usuários. Os demais usuários são criados pelo painel, em **Administrador**.

### 2.6 Conferir

1. Abra `https://crm.garciaimoveis.com.br`: cadeado válido, tela de login.
2. Entre com o administrador; erre a senha uma vez e confira a mensagem; saia.
3. Cadastre um imóvel de teste, envie uma foto, confira a foto na ficha e exclua o imóvel.
4. Configure o monitor (seção 7).

## 3. Atualização regular

```bash
cd /opt/crm-garcia
git rev-parse --short HEAD >> ~/publicacoes.log   # versão atual, para reverter
git pull --ff-only
crm up -d --build --wait
crm ps
docker image prune -f                             # remove imagens antigas sem uso
```

O `up --build` constrói as imagens novas antes de trocar os contêineres; o painel fica fora do ar por alguns segundos. Migrações novas rodam quando a API reinicia; se uma falhar, a API não sobe e o motivo aparece em `crm logs api`. Antes de uma atualização com migração, faça um backup (M1-05).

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

## 8. Testar a pilha localmente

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
crm-local exec -it api bun run usuario:inicial
```

Abra `https://crm.localhost:8443` (o navegador alerta sobre o certificado local; para confiar, importe o arquivo de `crm-local cp caddy:/data/caddy/pki/authorities/local/root.crt .`). Ao terminar: `crm-local down -v` (apaga só os volumes deste projeto local).
