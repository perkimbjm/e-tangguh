# Panduan Operator BPBD — Data Dasar SPM (Form 5.A)

Untuk peran **operator BPBD** (dan admin/super admin, yang memiliki seluruh hak operator).

> **Perlindungan data pribadi.** Daftar warga menampilkan NIK/KK tersamar. Membuka rincian lengkap
> dan menelusuri angka rekap tercatat di log audit. Buka rincian hanya bila diperlukan untuk tugas.

## 1. Persetujuan data

Menu **Persetujuan**: pilih kelurahan, periksa baris, lalu **Setujui terpilih** atau **Setujui
semua di kelurahan ini**. Untuk mengembalikan, pilih baris, tulis **catatan pengembalian** (wajib),
lalu **Kembalikan terpilih**. Hanya data disetujui yang masuk rekap dan ekspor.

## 2. Petugas (Form 5.A.5)

Menu **Petugas** → tambah petugas (NIK, jabatan, status kepegawaian, peran TRC/PPE/OPS, jenis
bencana) atau impor Form 5.A.5. Petugas yang juga warga kawasan rawan dikenali dari NIK dan tidak
digandakan. Penambahan dari basis data relawan belum tersedia (sumber relawan belum terhubung).

## 3. Kejadian bencana (Form 5.A.9–5.A.12)

Menu **Kejadian** → **Catat kejadian**: jenis, waktu kejadian dan laporan, lokasi, penetapan
status darurat. Kategori "< 24 jam"/"> 24 jam" dihitung otomatis dari selisih laporan dan
penetapan. Di rincian kejadian: tambah **warga terdampak** (status korban tersimpan berikut
riwayatnya) dan **petugas aktif**.

## 4. Peralatan dan logistik (Form 5.A.7, 5.A.8)

Menu **Peralatan** dan **Logistik**: nama, jumlah, satuan, jumlah baik/rusak, lokasi, institusi.

## 5. Rekap dan ekspor

- **Rekap** Form 5.A.3, 5.A.4, 5.A.6 seluruh kota; pilih angka untuk melihat baris penyusunnya
  (jumlah baris = angka sel).
- **Ekspor** XLSX/PDF per formulir, atau **paket ZIP** seluruh Form 5.A.1–5.A.12.

## 6. Tahun anggaran dan arsip

Menu **Tahun anggaran**: operator dapat melihat dan mengunduh **arsip finalisasi**. Finalisasi,
revisi, dan pembukaan tahun baru dilakukan admin — lihat `finalisasi-dan-revisi.md`.

## Uji ujung-ke-ujung (untuk tim teknis)

Lingkungan uji memakai basis data terpisah dan data sintetis:

```bash
DATABASE_URL=postgres://.../etangguh_e2e E2E_PASSWORD=<sandi-uji> pnpm --filter @etangguh/spm-fixtures e2e-seed
```

```bash
E2E_PASSWORD=<sandi-uji> E2E_BASE_URL=http://localhost:5173 pnpm test:e2e
```

Nama basis data wajib mengandung `test`, `e2e`, atau `load`; skrip menolak basis data lain.

## Batasan yang perlu diketahui

- Rekap dihitung saat dibuka (tidak di-cache); uji beban 200.000 warga sintetis tercatat di
  `specs/002-spm-data-dasar/load-test-result.md`.
- Beberapa tafsir kolom formulir masih menunggu konfirmasi BPBD (lihat bagian "Hal yang harus
  dikonfirmasi" di `specs/002-spm-data-dasar/tasks.md`) — periksa hasil ekspor sebelum dipakai
  sebagai laporan resmi.
