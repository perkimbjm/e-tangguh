import { createHmac } from 'node:crypto';

/**
 * Indeks buta: HMAC-SHA-256 atas nilai ternormalisasi dengan kunci terpisah dari kunci
 * enkripsi. Dipakai untuk mencari dan menjamin keunikan NIK/KK tanpa menyimpan nilai asli.
 */
export class BlindIndex {
  constructor(private readonly key: Buffer) {
    if (key.length < 32) throw new Error('Kunci indeks buta minimal 32 byte');
  }

  /** Normalisasi: buang spasi, titik, dan tanda hubung; huruf kecil. */
  static normalize(value: string): string {
    return value.replace(/[\s.-]/g, '').toLowerCase();
  }

  /** `domain` memisahkan ruang hash (mis. 'nik' dan 'kk') agar nilai sama tidak bertabrakan. */
  hash(domain: string, value: string): Buffer {
    const normalized = BlindIndex.normalize(value);
    if (!normalized) throw new Error('Nilai indeks buta kosong');
    return createHmac('sha256', this.key).update(`${domain}:${normalized}`, 'utf8').digest();
  }
}
