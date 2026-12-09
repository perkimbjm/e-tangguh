/** Normalisasi RT/RW: huruf besar, tanpa spasi, nol di depan angka dibuang ("003" → "3"). */
export function normalizeRtRw(value: string | number | null | undefined): string | null {
  if (value === null || value === undefined) return null;
  const s = String(value).trim().toUpperCase().replace(/\s+/g, '');
  if (!s) return null;
  const m = /^0*(\d+)([A-Z]?)$/.exec(s);
  if (m) return `${m[1] === '' ? '0' : m[1]}${m[2]}`;
  return /^[0-9A-Z]{1,6}$/.test(s) ? s : null;
}

const RT_RE = /\bRT\.?\s*[:-]?\s*(\d{1,3}[A-Z]?)\b/i;
const RW_RE = /\bRW\.?\s*[:-]?\s*(\d{1,3}[A-Z]?)\b/i;
const PAIR_RE = /\bRT\.?\s*[:-]?\s*(\d{1,3})\s*\/\s*(?:RW\.?\s*)?(\d{1,3})\b/i;

/**
 * Membaca RT dan RW dari teks alamat, mis. "Jl. Contoh RT 003 RW 002", "RT.03/RW.02",
 * "RT 3/2". Mengembalikan null bila salah satunya tidak ditemukan.
 */
export function parseRtRwFromAddress(address: string | null | undefined): { rt: string; rw: string } | null {
  if (!address) return null;
  const pair = PAIR_RE.exec(address);
  if (pair) return { rt: normalizeRtRw(pair[1])!, rw: normalizeRtRw(pair[2])! };
  const rt = RT_RE.exec(address)?.[1];
  const rw = RW_RE.exec(address)?.[1];
  if (!rt || !rw) return null;
  return { rt: normalizeRtRw(rt)!, rw: normalizeRtRw(rw)! };
}
