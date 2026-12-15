#!/usr/bin/env bash
# Prepara um servidor Ubuntu 24.04 novo para a produção do CRM Garcia (deploy/PRODUCAO.md, seção 1).
# Rode uma vez, como root, logo depois de criar o servidor:
#   bash servidor.sh
# Antes, a sua chave SSH pública precisa estar em /root/.ssh/authorized_keys (a Hostinger pede a
# chave ao criar o servidor). O script copia essa chave para o usuário `crm`, e só então desliga o
# login por senha e o login de root. Pode ser repetido: o que já está feito é mantido.
set -euo pipefail

if [[ $EUID -ne 0 ]]; then
	echo "Rode como root." >&2
	exit 1
fi
if ! grep -qE '^(ssh-|ecdsa-)' /root/.ssh/authorized_keys 2>/dev/null; then
	echo "Nenhuma chave SSH em /root/.ssh/authorized_keys. Adicione a sua antes (PRODUCAO.md, 1.0)." >&2
	exit 1
fi

export DEBIAN_FRONTEND=noninteractive
echo "== Pacotes e fuso horário"
apt-get update -q
apt-get full-upgrade -yq
apt-get install -yq ca-certificates curl ufw unattended-upgrades rclone
timedatectl set-timezone America/Sao_Paulo

echo "== Usuário crm, com a mesma chave SSH do root"
id crm &>/dev/null || adduser --disabled-password --gecos "" crm
usermod -aG sudo crm
install -d -m 700 -o crm -g crm /home/crm/.ssh
touch /home/crm/.ssh/authorized_keys
while read -r chave; do
	grep -qxF "$chave" /home/crm/.ssh/authorized_keys || echo "$chave" >>/home/crm/.ssh/authorized_keys
done < <(grep -E '^(ssh-|ecdsa-)' /root/.ssh/authorized_keys)
chown crm:crm /home/crm/.ssh/authorized_keys
chmod 600 /home/crm/.ssh/authorized_keys

echo "== SSH só por chave, sem root"
# O sshd fica com o primeiro valor que lê, e lê sshd_config.d em ordem alfabética: o prefixo 00
# passa à frente do 50-cloud-init.conf das imagens da nuvem, que pode ligar a senha.
cat >/etc/ssh/sshd_config.d/00-crm.conf <<'EOF'
PasswordAuthentication no
KbdInteractiveAuthentication no
PermitRootLogin no
EOF
sshd -t
# Lê a configuração inteira antes de procurar: `sshd -T | grep -q` faria o sshd morrer de SIGPIPE
# quando o grep para no primeiro achado, e o pipefail acusaria uma falha que não existe.
config_sshd=$(sshd -T)
for opcao in 'passwordauthentication no' 'kbdinteractiveauthentication no' 'permitrootlogin no'; do
	if ! grep -qx "$opcao" <<<"$config_sshd"; then
		echo "O sshd não ficou com '$opcao'; confira /etc/ssh/sshd_config e sshd_config.d." >&2
		exit 1
	fi
done
systemctl reload ssh

echo "== Firewall: 22, 80 e 443"
ufw default deny incoming
ufw default allow outgoing
ufw allow 22/tcp
ufw allow 80/tcp
ufw allow 443/tcp
ufw allow 443/udp
ufw --force enable

echo "== Atualizações de segurança automáticas (reinício às 4h quando preciso)"
cat >/etc/apt/apt.conf.d/20auto-upgrades <<'EOF'
APT::Periodic::Update-Package-Lists "1";
APT::Periodic::Unattended-Upgrade "1";
EOF
cat >/etc/apt/apt.conf.d/52crm-reinicio <<'EOF'
Unattended-Upgrade::Automatic-Reboot "true";
Unattended-Upgrade::Automatic-Reboot-Time "04:00";
EOF

echo "== Swap de 2 GB"
if ! swapon --show | grep -q .; then
	fallocate -l 2G /swapfile
	chmod 600 /swapfile
	mkswap /swapfile
	swapon /swapfile
	grep -q '^/swapfile ' /etc/fstab || echo '/swapfile none swap sw 0 0' >>/etc/fstab
fi

echo "== Docker (repositório oficial)"
if ! command -v docker &>/dev/null; then
	install -m 0755 -d /etc/apt/keyrings
	curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
	echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo "$VERSION_CODENAME") stable" \
		>/etc/apt/sources.list.d/docker.list
	apt-get update -q
	apt-get install -yq docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
fi
# Quem está no grupo docker tem poder de root no servidor: só o usuário crm.
usermod -aG docker crm

echo "== Pastas do CRM"
install -d -m 700 -o crm -g crm /etc/crm-garcia /var/backups/crm-garcia
install -d -o crm -g crm /opt/crm-garcia /opt/crm-garcia/deploy
if [[ ! -e /etc/crm-garcia/versao.env ]]; then
	echo "CRM_VERSAO=main" >/etc/crm-garcia/versao.env
	chown crm:crm /etc/crm-garcia/versao.env
	chmod 600 /etc/crm-garcia/versao.env
fi
atalho="alias crm='docker compose --env-file /etc/crm-garcia/producao.env --env-file /etc/crm-garcia/versao.env -f /opt/crm-garcia/deploy/compose.yml'"
grep -qxF "$atalho" /home/crm/.bashrc || echo "$atalho" >>/home/crm/.bashrc

echo
echo "Pronto. Se ainda não definiu a senha de sudo do usuário crm, defina agora, nesta mesma sessão:  passwd crm"
echo "Depois, em OUTRO terminal, confirme que  ssh crm@$(hostname -I | awk '{print $1}')  entra sem senha."
echo "O login de root por SSH já está desligado; o console da Hostinger continua disponível."
