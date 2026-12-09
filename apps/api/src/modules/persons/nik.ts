/** Normalisasi NIK/KK: buang spasi, titik, tanda hubung; wajib tepat 16 digit. */
export function normalizeId16(value: string): string | null {
  const digits = value.replace(/[\s.-]/g, '');
  return /^\d{16}$/.test(digits) ? digits : null;
}

/** Samaran untuk tampilan: 12 bintang + 4 digit terakhir. */
export function maskId16(last4: string | null): string | null {
  return last4 ? `************${last4}` : null;
}
