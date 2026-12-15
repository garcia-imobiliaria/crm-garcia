#!/usr/bin/env bash
# Restaura um backup feito por backup.sh: banco e volume de uploads. Ver deploy/PRODUCAO.md, seção 8.5.
#
# Uso: deploy/restore.sh [--substituir] ultimo|AAAA-MM-DD|AAAA-MM-DD_HHMMSS|PASTA
#   ultimo / data / nome  procura em BACKUP_DIR e, se não achar, baixa de BACKUP_REMOTO
#   PASTA                 caminho de uma pasta de backup já no servidor
#   --substituir          APAGA o banco e os uploads atuais antes de restaurar. Sem ele, o script
#                         só restaura num banco sem tabelas e num volume de uploads vazio.
set -euo pipefail
umask 077

# shellcheck source=deploy/backup-lib.sh
source "$(dirname "$0")/backup-lib.sh"
carregar_configuracao

uso() {
	echo "Uso: $0 [--substituir] ultimo|AAAA-MM-DD|AAAA-MM-DD_HHMMSS|PASTA" >&2
	exit 2
}

substituir=false
if [[ ${1:-} == --substituir ]]; then
	substituir=true
	shift
fi
[[ $# -eq 1 ]] || uso
pedido=$1

# 1. Localizar o backup.
if [[ -d $pedido ]]; then
	pasta=$(cd "$pedido" && pwd)
elif nome=$(find "$BACKUP_DIR" -mindepth 1 -maxdepth 1 -type d -printf '%f\n' 2>/dev/null | backup_escolher "$pedido"); then
	pasta="$BACKUP_DIR/$nome"
elif [[ -n $BACKUP_REMOTO ]] && nome=$(rclone lsf --dirs-only "$BACKUP_REMOTO" | backup_escolher "$pedido"); then
	echo "Baixando $nome de $BACKUP_REMOTO"
	mkdir -p "$BACKUP_DIR"
	rclone copy "$BACKUP_REMOTO/$nome" "$BACKUP_DIR/$nome.parcial"
	mv "$BACKUP_DIR/$nome.parcial" "$BACKUP_DIR/$nome"
	pasta="$BACKUP_DIR/$nome"
else
	echo "Nenhum backup encontrado para '$pedido' em $BACKUP_DIR${BACKUP_REMOTO:+ nem em $BACKUP_REMOTO}." >&2
	exit 1
fi
echo "Backup: $pasta"
(cd "$pasta" && sha256sum --quiet -c SHA256SUMS)

# 2. Conferir que o destino está vazio.
crm_compose up -d --wait db
tabelas=$(crm_compose exec -T db psql -U crm -d crm_imobiliario -At -c \
	"SELECT count(*) FROM pg_tables WHERE schemaname = 'public'")
arquivos=$(no_volume_uploads find /dados/uploads -mindepth 1 | wc -l)
if [[ $tabelas != 0 || $arquivos != 0 ]]; then
	if [[ $substituir != true ]]; then
		echo "Recusado: o destino não está vazio ($tabelas tabelas no banco, $arquivos itens em uploads)." >&2
		echo "Para APAGAR os dados atuais e restaurar por cima, repita com --substituir." >&2
		exit 1
	fi
	echo "--substituir: apagando o banco e os uploads atuais."
fi

# 3. Restaurar com o painel e a API parados.
crm_compose stop web api
if [[ $tabelas != 0 ]]; then
	crm_compose exec -T db psql -U crm -d postgres -v ON_ERROR_STOP=1 \
		-c "DROP DATABASE crm_imobiliario WITH (FORCE)" -c "CREATE DATABASE crm_imobiliario OWNER crm"
fi
if [[ $arquivos != 0 ]]; then
	no_volume_uploads find /dados/uploads -mindepth 1 -delete
fi
crm_compose exec -T db pg_restore -U crm -d crm_imobiliario --no-owner --exit-on-error \
	--single-transaction <"$pasta/banco.dump"
no_volume_uploads tar -C /dados/uploads -xf - <"$pasta/uploads.tar"
crm_compose up -d --wait

# 4. Conferir as contagens com as do momento do backup.
atual=$( (contagens_banco && contagem_uploads) | sort)
esperado=$(sort "$pasta/contagens.txt")
echo "Contagens restauradas:"
echo "$atual"
if [[ $atual != "$esperado" ]]; then
	echo "ATENÇÃO: diferem das gravadas no backup:" >&2
	echo "$esperado" >&2
	exit 1
fi
echo "Restauração concluída; contagens iguais às do backup."
