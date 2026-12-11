# Catatan uji pemulihan

Setiap uji pemulihan dicatat di sini (tanggal, sumber cadangan, tujuan, hasil, catatan).

## 2026-12-11: uji pertama (sandbox pengembangan, data sintetis)

| Butir | Hasil |
|---|---|
| Lingkungan | Sandbox pengembangan; Docker 29.9.3, PostGIS 16-3.4, age 1.1.1. **Bukan server produksi**, volume tidak terenkripsi (gerbang dilewati sadar dengan `SPM_VOLUME_ENCRYPTION=TIDAK-TERVERIFIKASI-SANDBOX`) |
| Sumber | Tumpukan `infra/docker-compose.prod.yml` (proyek `etangguh-demo`) berisi data **sintetis**: 13 warga, 13 orang, 5 titik rumah, 2 impor (1 berkas XLSX terenkripsi di volume), 5 akun, 19 entri audit |
| Cadangan | `backup.sh` → `.dump.age` 133 KB + `.tar.age` 31 KB + `.sha256`; salinan kedua terverifikasi `sha256sum -c`; durasi < 1 detik |
| Tujuan | Proyek compose terpisah `etangguh-restore` dengan volume kosong, `.env.prod` berkunci aplikasi sama |
| Pemulihan | `restore.sh` berhasil; durasi ± 15 detik termasuk start API dan migrasi |
| Jumlah baris | Identik dengan sumber (warga, orang, berkas, impor, akun, audit, titik rumah) |
| Uji fungsi | Masuk sebagai operator (200); rincian warga: NIK dan alamat terdekripsi; titik rumah terbaca; status impor `divalidasi`; unduh `errors.xlsx` dari berkas impor terenkripsi (200, ZIP sah) |
| Uji negatif | Satu bait cadangan diubah → `sha256sum` gagal, tidak ada perubahan. Kunci privat salah → ditolak sebelum layanan dihentikan. Basis data tujuan tidak kosong tanpa `--force` → ditolak. `--force` menimpa basis data berisi → berhasil, data kembali identik |

Kesimpulan: prosedur cadangan/pemulihan berfungsi pada data sintetis.

Belum teruji (wajib dilakukan saat pemasangan nyata):

- Pemulihan ke **server lain** dari lokasi kedua yang sesungguhnya (NAS kantor).
- Ukuran data realistis (puluhan ribu baris dan arsip finalisasi besar): ukur durasi dan RTO.
- Pemulihan di server dengan volume LUKS dan pembukaan kunci LUKS setelah reboot.
