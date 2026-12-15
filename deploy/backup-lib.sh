# Funções puras usadas por backup.sh e restore.sh (testes: tools/ci/test/backup-lib.test.ts).
# shellcheck shell=bash
#
# Cada backup é uma pasta com o nome AAAA-MM-DD_HHMMSS (hora local do servidor). Uma pasta em
# andamento ou que falhou termina em .parcial e nunca conta como backup.

# Lê nomes na entrada (um por linha, com ou sem "/" no fim) e imprime só os de backups completos,
# sem a barra, do mais antigo ao mais novo.
backups_completos() {
	sed 's:/$::' | grep -E '^[0-9]{4}-[0-9]{2}-[0-9]{2}_[0-9]{6}$' | sort || true
}

# Uso: backups_a_apagar MANTER < nomes
# Imprime os backups que sobram além dos MANTER mais novos, do mais antigo ao mais novo.
backups_a_apagar() {
	local manter=$1
	if ! [[ $manter =~ ^[0-9]+$ ]] || ((manter < 1)); then
		echo "Retenção inválida: '$manter' (use um número a partir de 1)." >&2
		return 2
	fi
	backups_completos | head -n "-$manter"
}

# Uso: backup_escolher ultimo|AAAA-MM-DD|AAAA-MM-DD_HHMMSS < nomes
# Imprime o backup pedido: o mais novo de todos, o mais novo da data ou o de nome exato.
# Retorna 1 se nenhum servir.
backup_escolher() {
	local pedido=$1 escolhido
	escolhido=$(backups_completos | while read -r nome; do
		if [[ $pedido == ultimo || $nome == "$pedido" || ${nome%_*} == "$pedido" ]]; then
			echo "$nome"
		fi
	done | tail -n 1)
	[[ -n $escolhido ]] || return 1
	echo "$escolhido"
}

# Uso: opcoes_compose PROJETO ARQUIVOS_COMPOSE ARQUIVOS_AMBIENTE
# Imprime, uma por linha, as opções do docker compose: -p PROJETO (se não for vazio), -f para cada
# arquivo de ARQUIVOS_COMPOSE e --env-file para cada um de ARQUIVOS_AMBIENTE (listas separadas
# por ":").
opcoes_compose() {
	local projeto=$1 lista arquivo
	[[ -z $projeto ]] || printf '%s\n' -p "$projeto"
	IFS=: read -ra lista <<<"$2"
	for arquivo in "${lista[@]}"; do
		printf '%s\n' -f "$arquivo"
	done
	IFS=: read -ra lista <<<"$3"
	for arquivo in "${lista[@]}"; do
		printf '%s\n' --env-file "$arquivo"
	done
}

# --- Ambiente (usado só pelos scripts; os testes não chamam) ---

# Lê a configuração do servidor e define os padrões. Variáveis (ver PRODUCAO.md, seção 8):
#   BACKUP_REMOTO     destino do rclone, ex.: gdrive-crm:crm-garcia-backups (obrigatório no backup)
#   BACKUP_DIR        pasta local dos backups (padrão /var/backups/crm-garcia)
#   BACKUP_MANTER     quantos backups manter, aqui e no remoto (padrão 14)
#   BACKUP_AVISO_URL  URL do monitor de execução (opcional): sucesso pinga a URL, falha pinga /fail
#   CRM_ENV_FILE      arquivos de ambiente do compose, separados por ":" (padrão: producao.env e
#                     versao.env em /etc/crm-garcia; o segundo guarda a versão implantada)
#   CRM_COMPOSE_FILE  compose da produção (padrão: compose.yml ao lado deste arquivo); vários
#                     arquivos separados por ":" (ensaios locais com override)
#   CRM_PROJETO       nome do projeto compose (vazio: o do compose.yml); só para ensaios locais
carregar_configuracao() {
	local config=${CRM_BACKUP_CONFIG:-/etc/crm-garcia/backup.env}
	if [[ -r $config ]]; then
		# shellcheck source=/dev/null
		source "$config"
	fi
	BACKUP_DIR=${BACKUP_DIR:-/var/backups/crm-garcia}
	BACKUP_MANTER=${BACKUP_MANTER:-14}
	BACKUP_REMOTO=${BACKUP_REMOTO:-}
	BACKUP_AVISO_URL=${BACKUP_AVISO_URL:-}
	CRM_ENV_FILE=${CRM_ENV_FILE:-/etc/crm-garcia/producao.env:/etc/crm-garcia/versao.env}
	CRM_COMPOSE_FILE=${CRM_COMPOSE_FILE:-$(dirname "${BASH_SOURCE[0]}")/compose.yml}
	CRM_PROJETO=${CRM_PROJETO:-}
}

# docker compose da produção (mesmo efeito do atalho `crm` de PRODUCAO.md).
crm_compose() {
	local opcoes
	mapfile -t opcoes < <(opcoes_compose "$CRM_PROJETO" "$CRM_COMPOSE_FILE" "$CRM_ENV_FILE")
	docker compose "${opcoes[@]}" "$@"
}

# Roda um programa num contêiner descartável da imagem da API, com o volume de uploads em
# /dados/uploads e o mesmo dono dos arquivos que a API grava.
# Uso: no_volume_uploads tar -C /dados/uploads -cf - .
no_volume_uploads() {
	local programa=$1
	shift
	crm_compose run --rm --no-deps -T --entrypoint "$programa" api "$@"
}

# Imprime "nome quantidade" das tabelas conferidas na restauração.
contagens_banco() {
	crm_compose exec -T db psql -U crm -d crm_imobiliario -v ON_ERROR_STOP=1 -At -F ' ' -c "
		SELECT 'imoveis', count(*) FROM imoveis
		UNION ALL SELECT 'fotos', count(*) FROM imovel_fotos
		UNION ALL SELECT 'contatos', count(*) FROM contatos
		UNION ALL SELECT 'usuarios', count(*) FROM usuarios"
}

# Imprime "arquivos N": quantos arquivos há no volume de uploads.
contagem_uploads() {
	local total
	total=$(no_volume_uploads find /dados/uploads -type f | wc -l)
	echo "arquivos $total"
}
