# e-Tangguh

Basis data BPBD Kota Banjarmasin untuk pelaporan Standar Pelayanan Minimal (SPM) sub-urusan
bencana dan basis data relawan. Spesifikasi ada di `specs/`, konstitusi di
`.specify/memory/constitution.md`.

> Status: **fondasi** (Phase 1-2 `specs/002-spm-data-dasar/tasks.md`). Fitur pendataan warga,
> rekap, dan ekspor formulir belum tersedia. Jangan memasukkan data warga nyata sebelum dasar
> hukum pemrosesan dikonfirmasi pejabat berwenang (lihat tasks.md).

## Struktur

| Folder            | Isi                                                                  |
| ----------------- | -------------------------------------------------------------------- |
| `apps/api`        | API NestJS (`/api/v1`), Drizzle ORM, migrasi di `src/db/migrations`  |
| `apps/web`        | Antarmuka React + Vite + Tailwind                                    |
| `packages/shared` | Skema Zod, peran, jenis bencana, kelompok umur (dipakai API dan web) |
| `infra`           | Docker Compose PostgreSQL + PostGIS untuk pengembangan               |

## Menjalankan di komputer pengembang

Prasyarat: Node.js 22 (`.nvmrc`), pnpm 10, Docker (atau PostgreSQL 16 + PostGIS 3.4).

```bash
pnpm install
```

```bash
docker compose -f infra/docker-compose.yml up -d
```

```bash
cp .env.example apps/api/.env
```

Isi `apps/api/.env`: buat `FIELD_ENC_KEY` dan `BLIND_INDEX_KEY` masing-masing dengan
`openssl rand -base64 32` (dua kunci berbeda). Lalu muat variabel dan jalankan migrasi:

```bash
cd apps/api && set -a && . ./.env && set +a && pnpm db:migrate
```

Data contoh (sintetis) untuk pengembangan, dengan kata sandi akun contoh pilihan Anda:

```bash
SEED_PASSWORD='kata-sandi-contoh-panjang' pnpm db:seed:spm
```

Jalankan API (port 3000) dan web (port 5173, mem-proxy `/api` ke API) di dua terminal:

```bash
pnpm --filter @etangguh/shared build && pnpm --filter @etangguh/api dev
```

```bash
pnpm --filter @etangguh/web dev
```

## Pemeriksaan

```bash
pnpm lint && pnpm typecheck && pnpm test
```

Uji integrasi butuh basis data kosong yang namanya mengandung `test` (isinya DIHAPUS):

```bash
TEST_DATABASE_URL=postgres://etangguh:etangguh@localhost:5432/etangguh_test pnpm test:integration
```

`pnpm lint` juga menegakkan batas 400 baris per berkas kode (konstitusi Prinsip VI).

## Dokumentasi SPM

- Panduan pendata: `docs/spm/panduan-pendata.md`
- Panduan operator (termasuk uji ujung-ke-ujung): `docs/spm/panduan-operator.md`
- Finalisasi, revisi, salin maju: `docs/spm/finalisasi-dan-revisi.md`
- Cadangan terenkripsi: `docs/operasi/cadangan.md`, skrip `infra/backup/` (uji: `docs/operasi/uji-pemulihan.md`)
- Pemasangan produksi (Docker + Caddy TLS, akun admin pertama, batas wilayah): `docs/operasi/pemasangan.md`
- Enkripsi volume LUKS dan gerbang rilis: `docs/operasi/enkripsi-volume.md`
- Uji beban rekap: `pnpm spm:load-test --residents 200000` (basis data terpisah; hasil di
  `specs/002-spm-data-dasar/load-test-result.md`)

## Catatan keamanan

- Kunci enkripsi dan rahasia sesi hanya di variabel lingkungan, tidak pernah di repositori.
  Kehilangan `FIELD_ENC_KEY` berarti NIK/KK terenkripsi tidak dapat dibaca lagi: simpan
  cadangan kunci terpisah dari cadangan basis data.
- Cookie sesi bertanda `Secure` hanya saat `NODE_ENV=production`; produksi WAJIB di belakang TLS.
- `infra/docker-compose.yml` hanya untuk pengembangan; produksi memakai `infra/docker-compose.prod.yml` lewat `infra/deploy.sh`.
