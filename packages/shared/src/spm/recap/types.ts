/**
 * Pustaka sel rekap (Form 5.A.3, 5.A.4, 5.A.6). Setiap sel punya SATU definisi
 * (sumber + ukuran + predikat) yang dipakai sama untuk menghitung angka dan untuk penelusuran,
 * sehingga jumlah baris penyusun selalu sama dengan nilai sel (contracts/forms.md).
 */
export const RECAP_FORMS = ['5.A.3', '5.A.4', '5.A.6'] as const;
export type RecapFormCode = (typeof RECAP_FORMS)[number];

/** `officer` = petugas/aparatur dari `officer_records` (US3). */
export type RecapSource = 'resident' | 'hazard_zone' | 'officer';

/**
 * - `jiwa`: jumlah warga.
 * - `kk`: jumlah keluarga berbeda (`count distinct family_id`).
 * - `kk_miskin`: keluarga berbeda yang kepala keluarganya miskin.
 * - `kk_variasi`: pasangan (keluarga, variasi kerawanan) berbeda = penjumlahan KK seluruh variasi.
 * - `kelurahan`: kelurahan berbeda pada kawasan rawan.
 * - `petugas`: jumlah petugas (sumber `officer`).
 */
export type RecapMeasure = 'jiwa' | 'kk' | 'kk_miskin' | 'kk_variasi' | 'kelurahan' | 'petugas';

export interface RecapPredicate {
  kelurahanId?: string;
  kecamatanId?: string;
  /** Kerawanan persis sama dengan bitmask ini (variasi Form 5.A.3). */
  hazardMask?: number;
  /** Memuat bit jenis bencana ini (Form 5.A.6). */
  hazardBit?: number;
  hasSpecialNeeds?: boolean;
  /** Kelompok umur selain dewasa (balita, anak, lansia). */
  vulnerableAge?: boolean;
  /** Penanda petugas (US3), mis. `employment:pns`, `role:trc_pdb`, `role:any`. */
  officerTag?: string;
  /** Petugas yang kelurahan tugasnya memiliki kawasan rawan pada tahun itu (Form 5.A.4). */
  inZone?: boolean;
}

export interface CellDefinition {
  formCode: RecapFormCode;
  rowKey: string;
  colKey: string;
  source: RecapSource;
  measure: RecapMeasure;
  predicate: RecapPredicate;
}

export type RecapRowKind = 'kelurahan' | 'subtotal' | 'total' | 'hazard';

export interface RecapLayoutRow {
  key: string;
  kind: RecapRowKind;
  /** Teks kolom label (no, kecamatan, kelurahan, jenis bencana, kelompok jenis, keterangan). */
  labels: Record<string, string>;
}

export interface RecapLayoutColumn {
  key: string;
  /** Nomor kolom formulir. */
  number: number;
  header: string;
  kind: 'label' | 'count';
}

export interface RecapLayout {
  formCode: RecapFormCode;
  columns: RecapLayoutColumn[];
  rows: RecapLayoutRow[];
  cells: CellDefinition[];
  /** Sel turunan = penjumlahan sel lain pada baris yang sama (mis. 5.A.6 kolom 11 = 4 + 10). */
  sums: { colKey: string; of: string[] }[];
  notes: string[];
}

/** Wilayah untuk menyusun baris; diurutkan kecamatan lalu kelurahan oleh pemanggil. */
export interface RecapKelurahan {
  id: string;
  name: string;
  kecamatanId: string;
  kecamatanName: string;
}

export interface RecapContext {
  kelurahan: RecapKelurahan[];
  /** Bitmask kerawanan berbeda pada warga tahun itu, urut naik (untuk 5.A.3). */
  variations: number[];
}

// ---- Bentuk respons API ----

export interface RecapCellValue {
  cellKey: string;
  /** null = belum dapat dihitung (sumber belum tersedia). */
  value: number | null;
}

export interface RecapTableRow {
  key: string;
  kind: RecapRowKind;
  labels: Record<string, string>;
  cells: Record<string, RecapCellValue>;
}

export interface RecapTable {
  formCode: RecapFormCode;
  year: number;
  columns: RecapLayoutColumn[];
  rows: RecapTableRow[];
  notes: string[];
}

export type RecapDrillRow =
  | { kind: 'warga'; id: string; fullName: string; nikMasked: string | null; kelurahanName: string; rw: string; rt: string }
  | { kind: 'keluarga'; familyId: string; kkMasked: string; headName: string | null; members: number; variation: string | null }
  | { kind: 'kelurahan'; id: string; name: string }
  | { kind: 'petugas'; id: string; fullName: string; position: string; kelurahanName: string | null };

export interface RecapDrilldown {
  cellKey: string;
  value: number | null;
  available: boolean;
  description: string;
  rows: RecapDrillRow[];
}
