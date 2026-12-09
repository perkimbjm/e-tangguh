import { REGULATION_REF, type FormDefinition } from './types';

/**
 * Form 5.A.12. Kepala disalin dari reference/form-headers/form-5a12.header.json.
 * Lembar kerja tidak memuat baris judul maupun baris penomoran kolom; judul adalah rumusan penyusun.
 */
export const form5A12: FormDefinition = {
  formCode: '5.A.12',
  version: 1,
  regulationRef: REGULATION_REF,
  effectiveFrom: '2026-01-01',
  title: 'DAFTAR KEJADIAN BENCANA',
  sheetName: '5.A.12 DAFTAR KEJADIAN BENCANA',
  headerLastRow: 3,
  cells: {
    A1: 'NO.',
    B1: 'NAMA KEJADIAN BENCANA',
    C1: 'TANGGAL KEJADIAN (DD/MM/YYYY)',
    D1: 'WAKTU KEJADIAN (JAM:MENIT)',
    E1: 'WAKTU LAPORAN KEJADIAN DITERIMA (JAM:MENIT)',
    F1: 'LOKASI',
    G1: 'STATUS DARURAT BENCANA',
    G2: 'TIDAK DIKELUARKAN',
    H2: 'DIKELUARKAN',
    H3: 'DIKELUARKAN <24JAM',
    I3: 'DIKELUARKAN >24 JAM',
  },
  mergedRanges: ['A1:A3', 'B1:B3', 'C1:C3', 'D1:D3', 'E1:E3', 'F1:F3', 'G1:I1', 'G2:G3', 'H2:I2'],
  columns: [
    { number: 1, letter: 'A', key: 'no', input: false },
    { number: 2, letter: 'B', key: 'name', input: true },
    { number: 3, letter: 'C', key: 'date', input: true },
    { number: 4, letter: 'D', key: 'time', input: true },
    { number: 5, letter: 'E', key: 'reportedTime', input: true },
    { number: 6, letter: 'F', key: 'locationText', input: true },
    { number: 7, letter: 'G', key: 'em_tidak', input: false },
    { number: 8, letter: 'H', key: 'em_kurang', input: false },
    { number: 9, letter: 'I', key: 'em_lebih', input: false },
  ],
};
