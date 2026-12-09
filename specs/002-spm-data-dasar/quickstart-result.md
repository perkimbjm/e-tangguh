# Hasil Skenario Quickstart (T129)

Tanggal: 2026-12-09. Seluruh data SINTETIS (NIK/KK berawalan 99, warga uji beban tanpa NIK).
Lingkungan: kontainer pengembangan (4 vCPU, PostgreSQL 16 + PostGIS), basis data terpisah untuk uji
otomatis (`etangguh_test`), E2E (`etangguh_e2e`), dan uji beban (`etangguh_load`).

## Perintah yang dijalankan

| Perintah di quickstart | Perintah nyata | Hasil |
|---|---|---|
| `pnpm db:seed:spm` | `pnpm db:seed:spm` (alias ke `@etangguh/api`; wajib `SEED_PASSWORD`) | tersedia; tidak dijalankan ulang di sesi ini |
| `pnpm spm:gen-fixture …` | sama | dipakai oleh uji impor dan E2E |
| `pnpm test --filter spm` | `pnpm test` | 66 + 26 + 3 uji lulus |
| `pnpm test:integration --filter spm` | `pnpm test:integration` | 14 berkas, 70 uji lulus |
| `pnpm test:e2e --grep spm` | `pnpm spm:e2e-seed` lalu `E2E_PASSWORD=… PW_CHROMIUM_PATH=… pnpm test:e2e` (API :3000, Vite :5173) | 5 lulus, 1 dilewati (alur data hanya di proyek desktop) |
| `pnpm spm:load-test --residents 200000` | sama, dengan `DATABASE_URL`, `API_URL`, `LOADTEST_IDENTIFIER`, `LOADTEST_PASSWORD` | LULUS setelah optimasi (lihat `load-test-result.md`) |

## Skenario

| # | Skenario | Bukti otomatis | Hasil |
|---|---|---|---|
| 1 | Unggah 1000 baris, 50 salah | `import.int.spec.ts` "1000 baris dengan 50 salah…"; E2E `import-approve-recap.e2e.ts` | LULUS (950 baru, 50 ditolak) |
| 2 | Konfirmasi → menunggu, rekap belum berubah | `import.int.spec.ts` "impor pendata menunggu persetujuan…" | LULUS |
| 3 | Operator menyetujui seluruh berkas | sama (persetujuan `batchId`); E2E (per kelurahan) | LULUS |
| 4 | Unggah ulang → 0 baru, 0 berubah | `import.int.spec.ts` | LULUS |
| 5 | RT/RW di luar kawasan → `DI_LUAR_KAWASAN_RAWAN` | `import.int.spec.ts` | LULUS |
| 6 | Pendata minta kelurahan lain → 403 | `residents-access.int.spec.ts`; `permission-matrix.int.spec.ts` | LULUS |
| 7 | Penelusuran sel = nilai | `recap.int.spec.ts` "untuk setiap sel…" | LULUS |
| 8 | Ubah kerawanan warga → angka variasi berpindah | `recap.int.spec.ts` "mengubah kerawanan satu warga…" | LULUS |
| 9 | Ekspor XLSX/PDF sesuai templat | `export-golden.int.spec.ts` (12 formulir + ZIP) | LULUS |
| 10 | Tambah petugas dari relawan terverifikasi | `officers.int.spec.ts` | **SEBAGIAN**: petugas manual/impor lulus; jalur "dari relawan" mengembalikan 501 karena sumber relawan belum terhubung |
| 11 | Darurat 10 jam → "< 24 jam" di 5.A.12 | `events.int.spec.ts` | LULUS |
| 12 | Tiga terdampak, ubah status → riwayat | `events.int.spec.ts` | LULUS |
| 13 | Warga tanpa NIK | `recap.int.spec.ts`, `export-golden.int.spec.ts` | LULUS |
| 14 | Finalisasi saat ada menunggu → ditolak | `fiscal-year-cycle.int.spec.ts` | LULUS |
| 15 | Final → ubah data 423; arsip ZIP | `fiscal-year-cycle.int.spec.ts` | LULUS |
| 16 | Revisi → arsip revisi 0 tetap ada | `fiscal-year-cycle.int.spec.ts` | LULUS |
| 17 | Salin maju | `fiscal-year-cycle.int.spec.ts` (uji memakai TA 2036 → 2037) | LULUS |
| 18 | Uji beban 200.000 warga ≤ 5 detik | `load-test-result.md` | LULUS (5.A.3 ±1,7 dtk; 5.A.4 ±2,1 dtk; 5.A.6 ±0,15 dtk) |
| 19 | NIK/KK tersamar; rincian diaudit | `residents-access.int.spec.ts`; `permission-matrix.int.spec.ts` | LULUS |

## Catatan dan batasan

- Skenario dijalankan lewat uji otomatis, bukan klik manual oleh petugas BPBD. Uji penerimaan
  pengguna (UAT) dengan petugas tetap diperlukan sebelum data nyata dimasukkan.
- E2E dijalankan di Chromium (desktop dan emulasi Pixel 7); peramban lain belum diuji. Pemindaian
  axe (WCAG 2.1 A/AA) lulus pada layar masuk, impor, warga, rekap; layar lain belum dipindai.
- E2E berjalan di CI (job `e2e` di `.github/workflows/ci.yml`, basis data PostGIS baru, kunci acak per jalannya). Disimulasikan lokal dengan basis data kosong: 5 lulus, 1 dilewati. Jalannya pertama di GitHub Actions belum teramati.
- Uji beban diukur di mesin pengembangan; ulangi di server sasaran sebelum rilis.
