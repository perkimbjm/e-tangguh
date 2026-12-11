# Cadangan Terenkripsi dan Pemulihan

Berlaku untuk server produksi e-Tangguh. Data dasar SPM memuat data pribadi (NIK, KK, alamat,
kebutuhan khusus); cadangan WAJIB terenkripsi, dibatasi aksesnya, dan diuji pemulihannya.

> **Disclaimer.** Dokumen ini panduan teknis, bukan kebijakan resmi. Masa simpan, lokasi
> penyimpanan, dan pejabat yang berwenang mengakses cadangan harus ditetapkan BPBD/Diskominfo sesuai
> UU 27/2022 (Pelindungan Data Pribadi) dan ketentuan arsip daerah. Contoh perintah perlu
> disesuaikan dengan server sasaran dan diuji sebelum dipakai.

> **Skrip siap pakai.** Untuk tumpukan `infra/docker-compose.prod.yml`, gunakan `infra/backup/backup.sh`
> dan `infra/backup/restore.sh` (petunjuk dan jadwal: `infra/backup/README.md`; hasil uji pemulihan:
> `docs/operasi/uji-pemulihan.md`). Arsip finalisasi kini disimpan terenkripsi di aplikasi
> (`files.is_encrypted`); contoh perintah di bawah tetap berlaku untuk pemasangan tanpa Docker.

## Apa yang dicadangkan

| Komponen                                                                           | Isi                                                                               | Cara                                                              |
| ---------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| Basis data PostgreSQL                                                              | seluruh tabel; kolom 🔒 sudah terenkripsi di tingkat aplikasi                     | `pg_dump -Fc`                                                     |
| Penyimpanan berkas (`FILE_STORAGE_DIR`)                                            | foto, bukti, **arsip finalisasi ZIP** (memuat data warga tidak terenkripsi kolom) | arsip `tar`                                                       |
| Kunci (`FIELD_ENC_KEY`, `FIELD_ENC_OLD_KEYS`, `BLIND_INDEX_KEY`, `SESSION_SECRET`) | rahasia aplikasi                                                                  | **terpisah** dari cadangan data, mis. brankas kata sandi instansi |

Tanpa `FIELD_ENC_KEY` (dan kunci lama yang masih dipakai), NIK/KK di cadangan tidak dapat dibaca.
Tanpa `BLIND_INDEX_KEY`, pencarian/penolakan NIK ganda tidak berfungsi. Kunci dan cadangan data
tidak boleh disimpan di tempat yang sama.

## Enkripsi cadangan

Gunakan enkripsi kunci publik (mis. [age](https://age-encryption.org) atau GnuPG) sehingga server
hanya memegang kunci **publik**; kunci privat pemulihan disimpan luring oleh dua pejabat berwenang.

```bash
pg_dump -Fc --no-owner "$DATABASE_URL" | age -r "$AGE_RECIPIENT" > etangguh-db-$(date +%F).dump.age
```

```bash
tar -C "$FILE_STORAGE_DIR" -cf - . | age -r "$AGE_RECIPIENT" > etangguh-berkas-$(date +%F).tar.age
```

```bash
sha256sum etangguh-*-$(date +%F).*.age > etangguh-$(date +%F).sha256
```

Jangan menaruh `DATABASE_URL` ber-kata-sandi di skrip yang tersimpan; gunakan `~/.pgpass`
(izin 600) atau variabel lingkungan layanan.

## Jadwal dan masa simpan (usulan, perlu ditetapkan)

- Harian: basis data + berkas, simpan 14 hari.
- Bulanan: simpan 12 bulan.
- Setiap **finalisasi tahun anggaran**: cadangan tambahan, disimpan sesuai masa simpan arsip.
- Satu salinan di lokasi berbeda (luar server), tetap terenkripsi.

## Uji pemulihan (minimal tiap 3 bulan)

Pulihkan ke server/basis data terpisah, BUKAN ke produksi:

```bash
age -d -i kunci-pemulihan.txt etangguh-db-YYYY-MM-DD.dump.age | pg_restore --no-owner -d postgres://.../etangguh_pulih
```

Lalu jalankan API terhadap basis data pulihan dengan kunci yang sama, buka satu rincian warga
(NIK terbaca), unduh satu arsip finalisasi dan cocokkan SHA-256-nya dengan menu **Tahun anggaran →
Arsip**. Catat tanggal, petugas, dan hasil uji. Hapus basis data pulihan setelah selesai.

## Larangan

- Cadangan, dump, atau arsip finalisasi DILARANG dimasukkan ke repositori, surel pribadi, atau
  layanan berbagi berkas publik.
- Jangan memakai data cadangan produksi untuk pengembangan atau uji; gunakan data sintetis
  (`tools/spm-fixtures`).
- Rotasi kunci enkripsi: tambahkan kunci lama ke `FIELD_ENC_OLD_KEYS` sebelum mengganti
  `FIELD_ENC_KEY`, dan pastikan cadangan lama masih dapat dibaca dengan kunci lama yang disimpan.
