import { REGULATION_REF, type FormDefinition } from './types';

/**
 * Form 5.A.6 (rekap, seluruhnya dihitung). Kepala disalin dari reference/form-headers/form-5a6.header.json.
 * Lembar kerja tidak memuat baris judul; judul di bawah adalah rumusan penyusun (perlu konfirmasi BPBD).
 */
export const form5A6: FormDefinition = {
  formCode: '5.A.6',
  version: 1,
  regulationRef: REGULATION_REF,
  effectiveFrom: '2026-01-01',
  title: 'REKAPITULASI WARGA NEGARA DAN PETUGAS BERDASARKAN JENIS BENCANA',
  sheetName: "5.A.6 REKAPITULASI WARGA NEGARA",
  headerLastRow: 3,
  cells: {
    "A1": "NO.",
    "B1": "JENIS BENCANA",
    "C1": "PENDUDUK",
    "F1": "PETUGAS (ORANG)",
    "K1": "TOTAL WAJIB LATIH (ORANG)",
    "C2": "JIWA",
    "D2": "KK",
    "E2": "DESA",
    "F2": "PETUGAS TRC PDB",
    "G2": "PETUGAS TRC KLB",
    "H2": "PETUGAS PPE",
    "I2": "PETUGAS OPERASI",
    "J2": "JUMLAH PETUGAS",
    "A3": "1",
    "B3": "2",
    "C3": "3",
    "D3": "4",
    "E3": "5",
    "F3": "6",
    "G3": "7",
    "H3": "8",
    "I3": "9",
    "J3": "10",
    "K3": "11 = 4 + 10"
  },
  mergedRanges: ["A1:A2", "B1:B2", "C1:E1", "F1:J1", "K1:K2"],
  columns: [
    { number: 1, letter: 'A', key: 'no', input: false },
    { number: 2, letter: 'B', key: 'jenis', input: false },
    { number: 3, letter: 'C', key: 'jiwa', input: false },
    { number: 4, letter: 'D', key: 'kk', input: false },
    { number: 5, letter: 'E', key: 'desa', input: false },
    { number: 6, letter: 'F', key: 'trc_pdb', input: false },
    { number: 7, letter: 'G', key: 'trc_klb', input: false },
    { number: 8, letter: 'H', key: 'ppe', input: false },
    { number: 9, letter: 'I', key: 'operasi', input: false },
    { number: 10, letter: 'J', key: 'petugas', input: false },
    { number: 11, letter: 'K', key: 'wajib_latih', input: false },
  ],
};
