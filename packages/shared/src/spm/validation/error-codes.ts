/** Kode galat per baris impor (contracts/import.md). */
export const IMPORT_ERROR_CODES = {
  NIK_PANJANG: 'NIK bukan 16 digit',
  NIK_GANDA_BERKAS: 'NIK muncul lebih dari sekali dalam berkas',
  NIK_KELURAHAN_LAIN: 'NIK sudah tercatat di kelurahan lain pada tahun yang sama',
  NIK_KOSONG_TANPA_ALASAN: 'NIK kosong dan alasan tidak diisi',
  KK_PANJANG: 'Nomor KK bukan 16 digit',
  NAMA_KOSONG: 'Nama tidak diisi',
  TANGGAL_TIDAK_SAH: 'Tanggal lahir tidak terbaca atau di masa depan',
  WILAYAH_TIDAK_DIKENAL: 'Kelurahan/kecamatan tidak dapat dipadankan',
  WILAYAH_BUKAN_HAK: 'Pendata mengunggah kelurahan selain miliknya',
  DI_LUAR_KAWASAN_RAWAN: 'RT/RW belum ditetapkan sebagai kawasan rawan',
  PILIHAN_TIDAK_SAH: 'Nilai pilihan di luar daftar',
  KEBUTUHAN_KHUSUS_KOSONG: '"Ya" tanpa jenis kebutuhan khusus',
  // Tambahan implementasi (perlu dikonfirmasi BPBD): formulir resmi tidak memiliki kolom RT/RW,
  // sehingga RT/RW dibaca dari kolom Alamat.
  RT_RW_TIDAK_TERBACA: 'RT dan RW tidak ditemukan pada kolom alamat',
  KOORDINAT_TIDAK_SAH: 'Lintang/bujur bukan angka atau di luar wilayah Kota Banjarmasin dan sekitarnya',
  // Form 5.A.2: baris harus merujuk warga yang sudah tercatat (Form 5.A.1) tahun itu.
  WARGA_TIDAK_TERDAFTAR: 'NIK tidak ditemukan pada daftar warga tahun ini',
  KERAWANAN_KOSONG: 'Tidak ada satu pun jenis kerawanan yang dicentang',
  // Wilayah dengan kemiripan 0,5-0,9 menunggu pilihan operator.
  WILAYAH_PERLU_DIPILIH: 'Padanan kelurahan perlu dipilih',
} as const;

export type ImportErrorCode = keyof typeof IMPORT_ERROR_CODES;

export interface RowError {
  /** Nomor kolom formulir (1-based); 0 bila menyangkut seluruh baris. */
  column: number;
  code: ImportErrorCode;
  message: string;
}

export function rowError(column: number, code: ImportErrorCode, detail?: string): RowError {
  return { column, code, message: detail ?? IMPORT_ERROR_CODES[code] };
}
