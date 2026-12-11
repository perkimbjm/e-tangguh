#!/usr/bin/env bash
# Cadangan terenkripsi e-Tangguh (T138): basis data (pg_dump format custom) dan volume berkas,
# masing-masing dienkripsi `age` ke kunci publik cadangan (BUKAN kunci aplikasi), diberi sidik
# SHA-256, lalu disalin ke lokasi kedua dan diverifikasi.
#
# Variabel (bisa ditaruh di infra/backup/backup.env, chmod 600):
#   AGE_RECIPIENTS_FILE  berkas kunci publik age (satu per baris); kunci privat disimpan luring
#   BACKUP_DIR           lokasi pertama (di volume terenkripsi)          [bawaan /var/backups/etangguh]
#   BACKUP_REMOTE_DIR    lokasi kedua (NAS/disk lain yang terpasang)     [wajib]
#   BACKUP_KEEP_DAYS     masa simpan cadangan harian                     [bawaan 30]
#   COMPOSE              perintah compose                                [bawaan: compose produksi]
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
[[ -f "$here/backup.env" ]] && source "$here/backup.env"

: "${AGE_RECIPIENTS_FILE:?isi AGE_RECIPIENTS_FILE (kunci publik age cadangan)}"
: "${BACKUP_REMOTE_DIR:?isi BACKUP_REMOTE_DIR (lokasi salinan kedua)}"
BACKUP_DIR="${BACKUP_DIR:-/var/backups/etangguh}"
BACKUP_KEEP_DAYS="${BACKUP_KEEP_DAYS:-30}"
COMPOSE="${COMPOSE:-docker compose --env-file $here/../.env.prod -f $here/../docker-compose.prod.yml}"

command -v age >/dev/null || { echo "age belum terpasang (apt install age)" >&2; exit 1; }
[[ -s "$AGE_RECIPIENTS_FILE" ]] || { echo "Berkas kunci publik age kosong/tidak ada" >&2; exit 1; }
umask 077
ts="$(date -u +%Y%m%dT%H%M%SZ)"
mkdir -p "$BACKUP_DIR" "$BACKUP_REMOTE_DIR"
work="$BACKUP_DIR/.tmp-$ts"
mkdir "$work"
trap 'rm -rf "$work"' EXIT

echo "[$ts] mencadangkan basis data"
$COMPOSE exec -T db pg_dump -U etangguh -d etangguh -Fc --no-owner \
  | age -R "$AGE_RECIPIENTS_FILE" -o "$work/etangguh-db-$ts.dump.age"

echo "[$ts] mencadangkan berkas unggahan/arsip"
$COMPOSE exec -T api tar -C /data/files -cf - . \
  | age -R "$AGE_RECIPIENTS_FILE" -o "$work/etangguh-files-$ts.tar.age"

(cd "$work" && sha256sum etangguh-db-"$ts".dump.age etangguh-files-"$ts".tar.age > "etangguh-$ts.sha256")
for f in "$work"/*; do
  [[ -s "$f" ]] || { echo "Berkas cadangan kosong: $f" >&2; exit 1; }
done
mv "$work"/* "$BACKUP_DIR"/

echo "[$ts] menyalin ke lokasi kedua"
cp "$BACKUP_DIR"/etangguh-*"$ts"* "$BACKUP_REMOTE_DIR"/
(cd "$BACKUP_REMOTE_DIR" && sha256sum -c --quiet "etangguh-$ts.sha256")

find "$BACKUP_DIR" "$BACKUP_REMOTE_DIR" -maxdepth 1 -name 'etangguh-*' -type f -mtime +"$BACKUP_KEEP_DAYS" -delete
echo "[$ts] selesai: $(cd "$BACKUP_DIR" && du -ch etangguh-*"$ts"* | tail -1 | cut -f1)"
