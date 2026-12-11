#!/usr/bin/env bash
# Gerbang rilis produksi (T137/T140): memastikan volume data terenkripsi, berkas rahasia ada dan
# tidak terbaca pengguna lain, lalu menjalankan tumpukan produksi.
#   ./infra/deploy.sh [argumen tambahan docker compose up, mis. --build]
set -euo pipefail
cd "$(dirname "$0")"

env_file=".env.prod"
if [[ ! -f "$env_file" ]]; then
  echo "infra/.env.prod belum ada (salin dari infra/env.prod.example)" >&2
  exit 1
fi
perm="$(stat -c '%a' "$env_file")"
if [[ "$perm" != "600" && "$perm" != "400" ]]; then
  echo "infra/.env.prod harus chmod 600 (sekarang $perm)" >&2
  exit 1
fi
for key in POSTGRES_PASSWORD SESSION_SECRET FIELD_ENC_KEY BLIND_INDEX_KEY SITE_ADDRESS CADDY_TLS; do
  if ! grep -Eq "^${key}=.+" "$env_file"; then
    echo "Nilai $key kosong di infra/.env.prod" >&2
    exit 1
  fi
done

if ! SPM_VOLUME_ENCRYPTION="$(./check-volume-encryption.sh)"; then
  echo "Rilis dihentikan: data harus disimpan di volume terenkripsi (docs/operasi/enkripsi-volume.md)" >&2
  exit 1
fi
export SPM_VOLUME_ENCRYPTION
echo "Volume data terenkripsi: $SPM_VOLUME_ENCRYPTION"

docker compose --env-file "$env_file" -f docker-compose.prod.yml up -d "$@"
docker compose --env-file "$env_file" -f docker-compose.prod.yml ps
