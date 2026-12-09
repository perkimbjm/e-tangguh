import { REGULATION_REF, type FormDefinition } from './types';

/**
 * Form 5.A.8. Kepala disalin dari reference/form-headers/form-5a8.header.json.
 * Judul tertulis di A1 lembar kerja.
 */
export const form5A8: FormDefinition = {
  formCode: '5.A.8',
  version: 1,
  regulationRef: REGULATION_REF,
  effectiveFrom: '2026-01-01',
  title: 'DAFTAR KETERSEDIAAN STOK LOGISTIK PENGUNGSIAN',
  sheetName: '5.A.8 DAFTAR KETERSEDIAAN STOK',
  headerLastRow: 4,
  cells: {
    A1: 'FORM 5.A.8 DAFTAR KETERSEDIAAN STOK LOGISTIK PENGUNGSIAN',
    A2: 'NO.',
    B2: 'NAMA BARANG',
    C2: 'JUMLAH/ SATUAN',
    D2: 'LOKASI',
    F2: 'KONDISI',
    D3: 'POSISI',
    E3: 'INSTITUSI PENANGGUNGJAWAB',
    F3: 'BAIK',
    G3: 'RUSAK',
    A4: '1',
    B4: '2',
    C4: '3',
    D4: '4',
    E4: '5',
    F4: '6',
    G4: '7',
  },
  mergedRanges: ['A1:H1', 'A2:A3', 'B2:B3', 'C2:C3', 'D2:E2', 'F2:G2'],
  columns: [
    { number: 1, letter: 'A', key: 'no', input: false },
    { number: 2, letter: 'B', key: 'name', input: true },
    { number: 3, letter: 'C', key: 'quantity', input: true },
    { number: 4, letter: 'D', key: 'locationText', input: true },
    { number: 5, letter: 'E', key: 'institution', input: true },
    { number: 6, letter: 'F', key: 'qtyGood', input: true },
    { number: 7, letter: 'G', key: 'qtyBroken', input: true },
  ],
};
