/** Normalisasi nilai sel lembar kerja (contracts/import.md, "Normalisasi otomatis"). */
export type CellValue = string | number | boolean | Date | null;

export function cellText(v: CellValue | undefined): string {
  if (v === null || v === undefined) return '';
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  return String(v).trim();
}

export type IdParse =
  | { kind: 'empty' }
  | { kind: 'ok'; value: string; fromNumber: boolean }
  | { kind: 'bad' }
  | { kind: 'reason'; reason: string };

/**
 * NIK/KK: teks atau angka; spasi, titik, tanda hubung dibuang; wajib 16 digit.
 * Teks tanpa angka sama sekali dianggap alasan "NIK belum ada" (mis. "belum ada: bayi").
 */
export function parseId16(v: CellValue | undefined): IdParse {
  if (typeof v === 'number') {
    if (!Number.isInteger(v) || v < 0) return { kind: 'bad' };
    const s = BigInt(v).toString();
    return s.length === 16 ? { kind: 'ok', value: s, fromNumber: true } : { kind: 'bad' };
  }
  const s = cellText(v);
  if (!s) return { kind: 'empty' };
  if (!/\d/.test(s)) return { kind: 'reason', reason: s.slice(0, 200) };
  const digits = s.replace(/[\s.\-']/g, '');
  return /^\d{16}$/.test(digits) ? { kind: 'ok', value: digits, fromNumber: false } : { kind: 'bad' };
}

export function parseGender(v: CellValue | undefined): 'L' | 'P' | null {
  const s = cellText(v).toLowerCase().replace(/\s+/g, '');
  if (s === 'l' || s === 'laki-laki' || s === 'lakilaki' || s === 'laki') return 'L';
  if (s === 'p' || s === 'perempuan' || s === 'wanita') return 'P';
  return null;
}

const pad = (n: number) => String(n).padStart(2, '0');

function validYmd(y: number, m: number, d: number): string | null {
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
  if (y < 1900) return null;
  return `${y}-${pad(m)}-${pad(d)}`;
}

/** Tanggal Excel (Date atau nomor seri) atau teks dd/mm/yyyy → 'YYYY-MM-DD'. */
export function parseDate(v: CellValue | undefined): string | null {
  if (v instanceof Date) {
    if (Number.isNaN(v.getTime())) return null;
    return validYmd(v.getUTCFullYear(), v.getUTCMonth() + 1, v.getUTCDate());
  }
  if (typeof v === 'number') {
    if (v < 1 || v > 80000) return null;
    const ms = Math.round((v - 25569) * 86400_000);
    const d = new Date(ms);
    return validYmd(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
  }
  const s = cellText(v);
  let m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(s);
  if (m) return validYmd(Number(m[3]), Number(m[2]), Number(m[1]));
  m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (m) return validYmd(Number(m[1]), Number(m[2]), Number(m[3]));
  return null;
}

/** "miskin" → true, "tidak miskin" → false. */
export function parsePoor(v: CellValue | undefined): boolean | null {
  const s = cellText(v).toLowerCase().replace(/\s+/g, ' ');
  if (s === 'miskin') return true;
  if (s === 'tidak miskin' || s === 'tdk miskin') return false;
  return null;
}

export function parseYesNo(v: CellValue | undefined): boolean | null {
  const s = cellText(v).toLowerCase();
  if (s === 'ya' || s === 'y') return true;
  if (s === 'tidak' || s === 't' || s === 'tdk') return false;
  return null;
}

const CHECKED = new Set(['v', 'x', '✓', '✔', '1', 'ya', 'y']);

/** Kolom centang: v, x, ✓, 1, ya → true; kosong → false; lainnya → null (tidak sah). */
export function parseCheck(v: CellValue | undefined): boolean | null {
  if (v === true) return true;
  if (v === false) return false;
  const s = cellText(v).toLowerCase();
  if (!s) return false;
  return CHECKED.has(s) ? true : null;
}

export function normalizeName(v: CellValue | undefined): string {
  return cellText(v).replace(/\s+/g, ' ').slice(0, 200);
}
