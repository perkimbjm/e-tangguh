# Pemasangan produksi e-Tangguh

Panduan memasang tumpukan produksi (`infra/docker-compose.prod.yml`): PostgreSQL/PostGIS, API, dan
Caddy (TLS otomatis + berkas antarmuka web). Semua perintah dijalankan dari akar repositori di server.

## Prasyarat server

| Kebutuhan | Keterangan |
|---|---|
| OS | Linux 64-bit (diuji: kontainer Debian bookworm; server disarankan Ubuntu 24.04 LTS / Debian 12) |
| Docker | Docker Engine ≥ 24 dengan plugin `docker compose` v2 |
| Disk data | Volume **terenkripsi LUKS** tempat `/var/lib/docker` (lihat [enkripsi-volume.md](enkripsi-volume.md)); wajib, dicek otomatis |
| Jaringan | Port 80 dan 443 terbuka ke pengguna; nama domain resmi mengarah ke IP server (untuk sertifikat ACME) |
| Alat | `age` (cadangan), `openssl` (membuat kunci) |
| Sumber daya | Minimal 2 vCPU, 4 GB RAM, 40 GB disk data (perkiraan awal; sesuaikan setelah uji beban T123) |

## 1. Siapkan rahasia

```bash
cp infra/env.prod.example infra/.env.prod
```

```bash
chmod 600 infra/.env.prod
```

Isi setiap nilai:

- `POSTGRES_PASSWORD`: `openssl rand -hex 24` (heksadesimal, aman dipakai di URL koneksi).
- `SESSION_SECRET`: `openssl rand -base64 48`.
- `FIELD_ENC_KEY` dan `BLIND_INDEX_KEY`: masing-masing `openssl rand -base64 32`, **harus berbeda**.
- `SITE_ADDRESS`: domain resmi, mis. `etangguh.bpbd.example.go.id`.
- `CADDY_TLS`: email admin untuk Let's Encrypt, atau `internal` untuk intranet tanpa akses ACME
  (peramban akan memperingatkan sertifikat; pasang CA Caddy di perangkat kantor bila memilih ini).

Simpan salinan `FIELD_ENC_KEY`, `BLIND_INDEX_KEY`, dan `SESSION_SECRET` **di luar server** (pengelola
sandi kantor atau amplop tersegel di brankas). Tanpa kunci ini, cadangan basis data tidak dapat dibaca.
Jangan pernah mengomit `.env.prod`.

## 2. Bangun dan jalankan

```bash
./infra/deploy.sh --build
```

Skrip ini (gerbang rilis):

1. menolak bila `infra/.env.prod` tidak ada, tidak `chmod 600`, atau nilai wajib kosong;
2. memeriksa `/var/lib/docker` berada di atas dm-crypt/LUKS (`infra/check-volume-encryption.sh`) dan
   mengekspor `SPM_VOLUME_ENCRYPTION`; tanpa variabel ini `docker compose` menolak start;
3. menjalankan `docker compose up -d` dan menampilkan status.

Migrasi basis data dijalankan otomatis setiap kali kontainer API start (idempoten).
Basis data tidak membuka port ke luar (jaringan `backend` bersifat internal).

Bila server memakai proxy TLS kantor saat build, tambahkan sertifikat CA kantor:
`docker build --secret id=extra_ca,src=/path/ca-kantor.pem ...` (lihat komentar di Dockerfile).

## 3. Buat akun super admin pertama

Kata sandi dibaca dari stdin (tidak masuk riwayat shell maupun daftar proses):

```bash
docker compose --env-file infra/.env.prod -f infra/docker-compose.prod.yml exec api node dist/db/cli/create-admin.js --email admin@bpbd.example.go.id
```

Ketik kata sandi (minimal 12 karakter) lalu Enter. Setelah masuk, buat akun admin/operator/pendata
lewat menu pengguna; jangan memakai akun super admin untuk pekerjaan harian.

## 4. Muat batas wilayah resmi

Berkas GeoJSON resmi dari BPBD/Pemko **tidak disimpan di repositori**. Muat kecamatan dulu, lalu kelurahan:

```bash
docker compose --env-file infra/.env.prod -f infra/docker-compose.prod.yml run --rm -v /srv/data/kecamatan.geojson:/tmp/w.geojson:ro api node dist/db/cli/load-regions.js --file /tmp/w.geojson --level kecamatan --code-prop KODE --name-prop NAMA --dry-run
```

Hapus `--dry-run` setelah laporan uji kering sesuai. Untuk kelurahan tambahkan `--parent-prop <properti kode kecamatan>`.
Koordinat wajib derajat WGS84 (EPSG:4326); ubah dulu bila berkas berproyeksi UTM:
`ogr2ogr -t_srs EPSG:4326 keluaran.geojson masukan.shp`.

## 5. Pemeriksaan setelah pemasangan

- `https://<domain>/api/v1/health` → `{"status":"ok"}`.
- Header respons memuat `Strict-Transport-Security`, `Content-Security-Policy`, `X-Frame-Options: DENY`.
- `http://<domain>` dialihkan ke HTTPS (308).
- `docker compose ... port db 5432` tidak menghasilkan port terbuka.
- Jadwalkan cadangan harian (lihat `infra/backup/README.md`) dan lakukan uji pemulihan pertama.

## Pembaruan versi

```bash
git pull
```

```bash
./infra/deploy.sh --build
```

Jalankan cadangan sebelum pembaruan. Rollback: checkout versi sebelumnya lalu `./infra/deploy.sh --build`;
bila migrasi baru sudah berjalan, pulihkan dari cadangan sebelum pembaruan (`infra/backup/restore.sh`).

## Batasan yang perlu diketahui

- `TRUST_PROXY` diset `uniquelocal`: hanya Caddy di jaringan Docker yang dipercaya mengisi
  `X-Forwarded-For`. Caddy sendiri tidak mempercayai header itu dari klien. Bila ada penyeimbang beban
  di depan Caddy, tambahkan `trusted_proxies` di `infra/proxy/Caddyfile` dengan IP penyeimbang beban.
- Tugas harian (pembersihan impor 7 hari, anonimisasi setelah masa simpan) berjalan di dalam proses API;
  hanya jalankan **satu** replika API.
- Uji pemasangan dilakukan di sandbox tanpa domain publik (`CADDY_TLS=internal`); penerbitan sertifikat
  Let's Encrypt asli baru teruji saat dipasang di server berdomain.
