#!/usr/bin/env bash
# Memeriksa bahwa direktori data Docker (volume db, berkas, dan cadangan lokal) berada di atas
# perangkat dm-crypt/LUKS (Prinsip I, T140). Keluaran: satu baris "luks:<perangkat>" bila lulus.
# Kode keluar 0 = terenkripsi, 1 = tidak terenkripsi/tidak dapat dipastikan.
set -euo pipefail

target="${1:-}"
if [[ -z "$target" ]]; then
  target="$(docker info --format '{{.DockerRootDir}}' 2>/dev/null || true)"
fi
if [[ -z "$target" || ! -e "$target" ]]; then
  echo "Direktori data Docker tidak ditemukan; sebutkan path sebagai argumen" >&2
  exit 1
fi

source_dev="$(findmnt -n -o SOURCE --target "$target" | sed 's/\[.*\]$//')"
if [[ -z "$source_dev" || ! -b "$source_dev" ]]; then
  echo "Perangkat untuk $target tidak dapat dipastikan ($source_dev)" >&2
  exit 1
fi

# Telusuri rantai perangkat ke atas (LVM di atas LUKS, LUKS di atas partisi, dll.).
if lsblk -s -n -o TYPE "$source_dev" 2>/dev/null | grep -qx 'crypt'; then
  crypt_dev="$(lsblk -s -n -l -o NAME,TYPE "$source_dev" | awk '$2=="crypt"{print $1; exit}')"
  echo "luks:${crypt_dev}"
  exit 0
fi

echo "TIDAK TERENKRIPSI: $target berada di $source_dev tanpa lapisan dm-crypt" >&2
exit 1
