# Cadangan dan pemulihan

| Berkas | Fungsi |
|---|---|
| `backup.sh` | `pg_dump` (format custom) + tar volume berkas, dienkripsi `age`, sidik SHA-256, salin ke lokasi kedua, hapus yang lebih tua dari masa simpan |
| `restore.sh` | verifikasi sidik → uji kunci → pulihkan basis data dan berkas ke tumpukan tujuan |

## Kunci

- Buat pasangan kunci **khusus cadangan** di komputer admin (bukan di server):
  `age-keygen -o cadangan-privat.txt` lalu `age-keygen -y cadangan-privat.txt > cadangan-publik.txt`.
- Hanya `cadangan-publik.txt` yang disalin ke server. Kunci privat disimpan luring (brankas/pengelola sandi),
  minimal dua salinan di dua tempat berbeda.
- Kunci aplikasi (`FIELD_ENC_KEY`, `BLIND_INDEX_KEY`) **tidak** ikut dicadangkan; simpan terpisah
  (lihat docs/operasi/pemasangan.md). Pemulihan butuh kunci cadangan **dan** kunci aplikasi yang sama.

## Konfigurasi

Buat `infra/backup/backup.env` (chmod 600, tidak dikomit):

```bash
AGE_RECIPIENTS_FILE=/etc/etangguh/cadangan-publik.txt
BACKUP_DIR=/var/backups/etangguh
BACKUP_REMOTE_DIR=/mnt/nas-bpbd/etangguh
BACKUP_KEEP_DAYS=30
```

`BACKUP_DIR` berada di volume terenkripsi; `BACKUP_REMOTE_DIR` adalah lokasi kedua (NAS kantor atau disk
lain) yang sudah terpasang. Isi cadangan sudah terenkripsi `age`, sehingga lokasi kedua tidak harus
terenkripsi, tetapi aksesnya tetap dibatasi.

## Jadwal

Harian pukul 01.17 WITA (cron server dalam zona Asia/Makassar):

```bash
17 1 * * * root /opt/e-tangguh/infra/backup/backup.sh >> /var/log/etangguh-backup.log 2>&1
```

- Pantau log; cadangan gagal harus ditindaklanjuti di hari yang sama.
- **Uji pemulihan** minimal tiap 3 bulan dan setiap selesai finalisasi tahun anggaran, ke server/
  proyek compose terpisah; catat hasilnya di `docs/operasi/uji-pemulihan.md`.

## Memulihkan

Ke tumpukan kosong (server pengganti atau proyek compose lain dengan `.env.prod` berkunci aplikasi sama):

```bash
./infra/backup/restore.sh --sums /mnt/nas-bpbd/etangguh/etangguh-<TS>.sha256 --identity /media/usb/cadangan-privat.txt
```

`--force` diperlukan untuk menimpa basis data yang tidak kosong. Skrip berhenti tanpa mengubah apa pun bila
sidik tidak cocok atau kunci salah. Variabel `COMPOSE` dapat diisi untuk menunjuk proyek compose lain.

## Batasan

- Cadangan bersifat logis (`pg_dump`), bukan point-in-time recovery; data sejak cadangan terakhir dapat
  hilang (RPO ≤ 24 jam dengan jadwal harian).
- Selama `pg_dump` berjalan, data tetap dapat ditulis; dump konsisten pada satu snapshot transaksi, tetapi
  tar berkas diambil sesudahnya, sehingga berkas yang diunggah di antara keduanya bisa tidak terwakili.
