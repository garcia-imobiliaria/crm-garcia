#!/usr/bin/env bash
# Backup do CRM: dump do banco (pg_dump -Fc) e arquivo tar das fotos e documentos, numa pasta
# AAAA-MM-DD_HHMMSS em BACKUP_DIR, copiada para BACKUP_REMOTO (Google Drive) com rclone. Mantém
# os BACKUP_MANTER mais novos aqui e no remoto. Sai com código diferente de zero em qualquer falha
# e avisa o monitor (BACKUP_AVISO_URL). Agendado pelo crm-backup.timer e rodado antes de cada
# implantação pelo workflow Deploy; ver deploy/PRODUCAO.md, seção 8.
set -euo pipefail
umask 077

# shellcheck source=deploy/backup-lib.sh
source "$(dirname "$0")/backup-lib.sh"
carregar_configuracao

avisar_monitor() {
	[[ -n $BACKUP_AVISO_URL ]] || return 0
	curl -fsS -m 10 --retry 3 -o /dev/null "$BACKUP_AVISO_URL$1" ||
		echo "Aviso: o monitor não respondeu ($BACKUP_AVISO_URL$1)." >&2
}

ao_sair() {
	local codigo=$?
	if ((codigo != 0)); then
		echo "BACKUP FALHOU (código $codigo). Veja as mensagens acima." >&2
		avisar_monitor /fail
	fi
}
trap ao_sair EXIT

if [[ -z $BACKUP_REMOTO ]]; then
	echo "Defina BACKUP_REMOTO (ex.: gdrive-crm:crm-garcia-backups) em /etc/crm-garcia/backup.env." >&2
	exit 1
fi

mkdir -p "$BACKUP_DIR"
exec 9>"$BACKUP_DIR/.trava"
flock -n 9 || {
	echo "Outro backup está em andamento." >&2
	exit 1
}
# Restos de execuções que falharam no meio.
rm -rf "$BACKUP_DIR"/*.parcial

nome=$(date +%Y-%m-%d_%H%M%S)
pasta="$BACKUP_DIR/$nome.parcial"
mkdir "$pasta"
echo "Backup $nome em $BACKUP_DIR"

# Banco antes das fotos: uma foto enviada no intervalo só sobra no tar, sem quebrar nada.
crm_compose exec -T db pg_dump -U crm -d crm_imobiliario -Fc >"$pasta/banco.dump"
crm_compose exec -T db pg_restore --list >/dev/null <"$pasta/banco.dump"
contagens_banco >"$pasta/contagens.txt"
no_volume_uploads tar -C /dados/uploads -cf - . >"$pasta/uploads.tar"
echo "arquivos $(tar -tf "$pasta/uploads.tar" | grep -vc '/$' || true)" >>"$pasta/contagens.txt"
(cd "$pasta" && sha256sum banco.dump uploads.tar contagens.txt >SHA256SUMS)
mv "$pasta" "$BACKUP_DIR/$nome"
du -sh "$BACKUP_DIR/$nome"
cat "$BACKUP_DIR/$nome/contagens.txt"

rclone copy "$BACKUP_DIR/$nome" "$BACKUP_REMOTO/$nome"
echo "Copiado para $BACKUP_REMOTO/$nome"

rclone lsf --dirs-only "$BACKUP_REMOTO" | backups_a_apagar "$BACKUP_MANTER" | while read -r antigo; do
	rclone purge "$BACKUP_REMOTO/$antigo"
	echo "Apagado do remoto: $antigo"
done
find "$BACKUP_DIR" -mindepth 1 -maxdepth 1 -type d -printf '%f\n' |
	backups_a_apagar "$BACKUP_MANTER" | while read -r antigo; do
	rm -rf "${BACKUP_DIR:?}/$antigo"
	echo "Apagado daqui: $antigo"
done

avisar_monitor ""
echo "Backup $nome concluído."
