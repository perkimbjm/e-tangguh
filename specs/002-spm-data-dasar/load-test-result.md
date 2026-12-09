# Hasil Uji Beban Rekap (T123, SC-006)

Tanggal: 2026-12-09. Skrip: `tools/spm-fixtures/src/load-test.ts` (`pnpm spm:load-test`).
Target: rekap seluruh kota (Form 5.A.3, 5.A.4, 5.A.6) ≤ 5 detik dengan 200.000 warga.

## Lingkungan

- Kontainer pengembangan: 4 vCPU, 15 GB RAM, PostgreSQL 16.16 bawaan (konfigurasi standar,
  `work_mem` 4 MB), API hasil build (`node dist/main.js`, NODE_ENV=production) di mesin yang sama.
- Basis data terpisah `etangguh_load` (bukan basis data uji otomatis maupun produksi).
- Data SINTETIS: 52 kelurahan, 10 kawasan (RW) per kelurahan, 200.000 warga tanpa NIK (alasan
  "uji beban"), 1 KK per 4 warga, 20% miskin, ±2,7% berkebutuhan khusus. Alamat/KK terenkripsi
  diisi bita tiruan (tidak dibaca rekap). Waktu diukur dari klien HTTP (termasuk serialisasi JSON).

## Hasil

| Skenario | Form | Pertama | Median | Maks | Status |
|---|---|---|---|---|---|
| Awal, 406 variasi kerawanan (acak 10 bit) | 5.A.3 | > 10 menit (dihentikan) | – | – | GAGAL |
| Awal, 15 variasi, tanpa KK | 5.A.3 | 6.545 ms | 6.735 ms | 7.024 ms | GAGAL |
| Awal, 15 variasi, dengan KK | 5.A.3 / 5.A.4 | 6.889 / 3.631 ms | – | 6.956 / 3.681 ms | GAGAL |
| **Setelah optimasi**, 15 variasi (4 jenis bahaya) | 5.A.3 | 1.682 ms | 1.658 ms | 1.682 ms | LULUS |
| | 5.A.4 | 2.113 ms | 2.074 ms | 2.148 ms | LULUS |
| | 5.A.6 | 143 ms | 141 ms | 143 ms | LULUS |
| **Setelah optimasi**, 63 variasi (6 jenis bahaya) | 5.A.3 | 1.783 ms | 1.783 ms | 1.877 ms | LULUS |
| | 5.A.4 | 2.060 ms | 2.060 ms | 2.086 ms | LULUS |
| | 5.A.6 | 168 ms | 167 ms | 168 ms | LULUS |

## Perbaikan yang dilakukan

Rekap 5.A.3 semula menghitung ±1.700 sel dengan satu ekspresi `count(… ) FILTER` per sel (7 kali
pindai penuh, ratusan `count(DISTINCT)` yang masing-masing mengurutkan data). Ditambahkan jalur
cepat `apps/api/src/modules/spm/recap/recap-fast-path.ts`: satu pindai, tiap baris dipetakan ke
kunci wilayah (kelurahan/kecamatan/seluruh) × variasi, diagregasi per kunci dengan hash aggregate,
lalu digabung ke daftar sel. Penelusuran sel tetap memakai predikat lama; uji
`recap.int.spec.ts` memastikan jumlah baris penelusuran = nilai sel untuk setiap sel.

## Batasan dan catatan

- Diukur pada satu mesin dengan beban tunggal (tanpa pengguna serentak). Kinerja server produksi
  bergantung pada CPU, disk, dan konfigurasi PostgreSQL; ulangi uji ini di server sasaran sebelum
  rilis.
- Jumlah variasi kerawanan yang sangat besar (ratusan kombinasi) melebarkan Form 5.A.3 dan belum
  diuji setelah optimasi; profil kota diperkirakan ≤ 63 kombinasi.
- 5.A.4 masih memakai jalur umum (±2,1 detik); bila data tumbuh jauh di atas 200.000 warga, jalur
  cepat perlu diperluas untuk predikat kebutuhan khusus/kelompok umur.
- Rekap tidak di-cache; setiap pembukaan menghitung ulang dari data terkini.
