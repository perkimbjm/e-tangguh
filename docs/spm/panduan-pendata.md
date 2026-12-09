# Panduan Pendata Kelurahan — Data Dasar SPM (Form 5.A)

Panduan ini untuk akun berperan **pendata kelurahan**. Akun Anda terikat pada satu kelurahan;
data kelurahan lain tidak dapat dilihat maupun diubah.

> **Perlindungan data pribadi.** NIK, nomor KK, alamat, dan kebutuhan khusus adalah data pribadi
> (UU 27/2022). Jangan mengirim berkas warga lewat aplikasi percakapan atau surel pribadi, jangan
> menyimpan salinan di perangkat bersama, dan hapus berkas unggahan dari perangkat setelah impor
> selesai. Setiap pembukaan rincian warga tercatat di log audit.

## 1. Memilih tahun anggaran

Pilih tahun di kanan atas ("Tahun anggaran"). Tahun berstatus **Final (terkunci)** tidak dapat
diubah; hubungi operator BPBD bila perlu revisi.

## 2. Mengisi data warga satu per satu

Menu **Data warga** → **Tambah warga**.

- NIK 16 digit. Bila warga belum memiliki NIK, tandai bahwa NIK belum ada dan isi "Alasan NIK belum ada"; data
  tetap dihitung di rekap dan muncul di **Kelengkapan**.
- RT/RW harus berada di kawasan rawan yang telah ditetapkan BPBD. Bila ditolak dengan pesan
  "di luar kawasan rawan", periksa RT/RW atau minta BPBD menambahkan kawasannya.
- Data baru berstatus **menunggu** sampai disetujui operator BPBD dan belum dihitung di rekap.

## 3. Mengimpor lembar kerja

Menu **Impor**.

1. Pilih **Form 5.A.1** atau **5.A.2**, lalu **Unduh templat**. Gunakan templat ini, bukan berkas
   lama, agar kolom sesuai.
2. Format kolom NIK/KK sebagai **teks** (digit depan tidak hilang). Tulis RT dan RW di kolom alamat,
   mis. `RT 003 RW 002`.
3. **Unggah dan validasi** (maks. 10 MB). Berkas disimpan terenkripsi hanya sampai impor
   dikonfirmasi atau dibatalkan, lalu dihapus; impor yang dibiarkan lebih dari 7 hari dibatalkan
   otomatis.
4. Baca **pratinjau**: jumlah baru/berubah/ditolak. Unduh **daftar baris ditolak** untuk melihat
   baris, kolom, dan kode galat; perbaiki di berkas asal lalu unggah ulang. Daftar galat hanya
   dapat diunduh selama impor belum dikonfirmasi/dibatalkan.
5. Bila ada ejaan kelurahan yang tidak dikenali, pilih **padanannya** terlebih dahulu.
6. **Konfirmasi impor**. Unggah ulang berkas yang sama tidak menggandakan data (0 baru, 0 berubah).

## 4. Memantau kelengkapan dan pengembalian

- Menu **Kelengkapan**: jumlah warga, yang menunggu, belum lengkap, dan tanpa NIK.
- Data yang **dikembalikan** operator memuat catatan alasan; perbaiki lalu simpan ulang.

## 5. Rekap

- **Rekap** hanya menghitung data **disetujui** dan **aktif** di kelurahan Anda.
- Pendata kelurahan **tidak dapat mengekspor** formulir. Ekspor Form 5.A.1-5.A.12 dilakukan
  operator/admin BPBD.

## 6. Warga pindah/meninggal

Buka rincian warga → **Nonaktifkan**, isi alasan dan tanggal. Data tidak dihapus agar riwayat
tetap dapat diperiksa.

## Batasan yang perlu diketahui

- Rekap tidak menghitung data yang masih menunggu persetujuan.
- Perubahan kawasan rawan hanya dapat dilakukan admin BPBD.
- Aplikasi tidak memeriksa kebenaran NIK ke Dukcapil; pastikan data bersumber dari dokumen sah.
