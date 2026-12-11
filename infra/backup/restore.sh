#!/usr/bin/env bash
# Pemulihan cadangan e-Tangguh (T139) ke basis data dan volume berkas KOSONG.
#   ./restore.sh --sums <etangguh-TS.sha256> --identity <kunci-privat-age.txt> [--force]
# Berkas .dump.age dan .tar.age dicari di direktori yang sama dengan berkas .sha256.
# Urutan: verifikasi sidik → hentikan api → pulihkan db → pulihkan berkas → jalankan api.
# Kunci aplikasi (FIELD_ENC_KEY, BLIND_INDEX_KEY) TIDAK ada di cadangan; .env.prod tujuan wajib
# memakai kunci yang sama dengan sistem asal, jika tidak data terenkripsi tidak terbaca.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
COMPOSE="${COMPOSE:-docker compose --env-file $here/../.env.prod -f $here/../docker-compose.prod.yml}"

sums="" identity="" force=0
while [[ $# -gt 0 ]]; do
  case "$1" in
    --sums) sums="$2"; shift 2 ;;
    --identity) identity="$2"; shift 2 ;;
    --force) force=1; shift ;;
    *) echo "Argumen tidak dikenal: $1" >&2; exit 2 ;;
  esac
done
[[ -f "$sums" && -f "$identity" ]] || { echo "Pakai: restore.sh --sums <berkas.sha256> --identity <kunci.txt> [--force]" >&2; exit 2; }
dir="$(cd "$(dirname "$sums")" && pwd)"
ts="$(basename "$sums" .sha256)"; ts="${ts#etangguh-}"
db_file="$dir/etangguh-db-$ts.dump.age"
files_file="$dir/etangguh-files-$ts.tar.age"

echo "Memverifikasi sidik SHA-256"
(cd "$dir" && sha256sum -c --quiet "$(basename "$sums")")

echo "Memeriksa kunci privat dapat membuka cadangan"
magic="$(age -d -i "$identity" "$db_file" 2>/dev/null | head -c 5 || true)"
if [[ "$magic" != "PGDMP" ]]; then
  echo "Kunci privat tidak cocok atau berkas basis data rusak; tidak ada yang diubah." >&2
  exit 1
fi
age -d -i "$identity" "$files_file" 2>/dev/null | tar -tf - >/dev/null || {
  echo "Arsip berkas tidak dapat dibuka dengan kunci ini; tidak ada yang diubah." >&2
  exit 1
}

$COMPOSE up -d db
for _ in $(seq 1 60); do $COMPOSE exec -T db pg_isready -U etangguh -d etangguh >/dev/null 2>&1 && break; sleep 2; done
# Tabel bawaan PostGIS (spatial_ref_sys) tidak dihitung.
tables="$($COMPOSE exec -T db psql -U etangguh -d etangguh -tAc "SELECT count(*) FROM pg_tables WHERE schemaname IN ('public','drizzle') AND tablename <> 'spatial_ref_sys'")"
if [[ "$tables" != "0" && "$force" != "1" ]]; then
  echo "Basis data tujuan tidak kosong ($tables tabel). Pakai --force untuk menimpa." >&2
  exit 1
fi

$COMPOSE stop api proxy >/dev/null 2>&1 || true
echo "Memulihkan basis data"
age -d -i "$identity" "$db_file" \
  | $COMPOSE exec -T db pg_restore -U etangguh -d etangguh --clean --if-exists --no-owner --exit-on-error

echo "Memulihkan berkas"
$COMPOSE run --rm --no-deps -T --entrypoint sh api -c 'find /data/files -mindepth 1 -delete' >/dev/null
age -d -i "$identity" "$files_file" \
  | $COMPOSE run --rm --no-deps -T --entrypoint tar api -xf - -C /data/files

$COMPOSE up -d api proxy
echo "Pemulihan selesai dari cadangan $ts. Periksa: masuk sebagai admin, buka arsip finalisasi, unduh satu berkas."
