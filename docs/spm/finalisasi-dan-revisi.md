# Finalisasi, Revisi, dan Salin Maju Tahun Anggaran

Untuk peran **admin BPBD** dan **super admin**. Operator hanya dapat melihat dan mengunduh arsip.

## Status tahun

| Status           | Arti                              | Dapat diubah?                                    |
| ---------------- | --------------------------------- | ------------------------------------------------ |
| Terbuka          | tahun berjalan                    | ya                                               |
| Final (terkunci) | sudah difinalkan; arsip tersimpan | tidak (423) — juga dicegah di tingkat basis data |
| Revisi           | dibuka kembali dengan alasan      | ya, sampai difinalkan lagi                       |

## Finalisasi

1. Pastikan **tidak ada data menunggu persetujuan** (menu Persetujuan / Kelengkapan). Finalisasi
   ditolak selama masih ada baris `menunggu`.
2. Menu **Tahun anggaran** → **Finalkan** → konfirmasi.
3. Sistem membuat **arsip ZIP** (XLSX + PDF Form 5.A.1–5.A.12), menyimpan cuplikan rekap
   5.A.3/5.A.4/5.A.6 dan **sidik SHA-256**, lalu mengunci tahun. Semuanya dalam satu transaksi:
   bila salah satu langkah gagal, tahun tetap terbuka.

Sidik SHA-256 dapat dipakai untuk membuktikan bahwa arsip yang diserahkan sama dengan yang
tersimpan (bandingkan dengan `sha256sum berkas.zip`).

## Revisi

1. Pada tahun berstatus final, pilih **Buka revisi**, isi **alasan** (min. 10 karakter).
2. Nomor revisi naik satu; tahun dapat diubah kembali.
3. Setelah perbaikan, **Finalkan** lagi: arsip revisi baru dibuat dengan alasan tadi.
   Arsip revisi sebelumnya **tidak dihapus** dan tetap dapat diunduh (arsip hanya-tambah).

## Membuka tahun baru dengan salin maju

Pada formulir **Buka tahun**, isi tahun baru dan pilih **Salin maju dari** tahun sumber.

| Disalin                            | Tidak disalin                        |
| ---------------------------------- | ------------------------------------ |
| kawasan rawan                      | kejadian bencana                     |
| warga **aktif** yang **disetujui** | warga terdampak dan petugas kejadian |
| petugas                            | permintaan koreksi                   |
| peralatan dan stok logistik        | riwayat impor                        |

Tanggal acuan umur tahun baru = 31 Desember tahun baru; batas kelompok umur ikut tahun sumber.
Kelompok umur dihitung ulang, kecuali baris yang dikoreksi manual. Semua salinan dibuat dalam satu
transaksi.

## Batasan dan hal yang perlu diantisipasi

- Finalisasi membuat seluruh ekspor saat itu juga; dengan data besar dapat memakan waktu dan
  menahan penulisan pada tahun tersebut selama prosesnya. Lakukan di luar jam sibuk.
- Ukuran arsip maks. 200 MB; arsip disimpan pada penyimpanan berkas server. Pastikan termasuk dalam
  cadangan (lihat `docs/operasi/cadangan.md`).
- Belum dikonfirmasi BPBD: apakah data `dikembalikan` juga menahan finalisasi, masa simpan arsip,
  dan apakah warga nonaktif/kejadian lintas tahun perlu disalin maju.
