import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

const IV_LEN = 12;
const TAG_LEN = 16;
const KEY_LEN = 32;

/**
 * Enkripsi per kolom AES-256-GCM. Format keluaran:
 * `versi kunci (1 byte) | iv (12 byte) | tag (16 byte) | ciphertext`.
 * Versi kunci memungkinkan rotasi: data lama tetap dapat dibaca dengan kunci lama.
 */
export class FieldCipher {
  private readonly keys = new Map<number, Buffer>();

  constructor(
    private readonly activeVersion: number,
    keys: Record<number, Buffer>,
  ) {
    if (!Number.isInteger(activeVersion) || activeVersion < 1 || activeVersion > 255) {
      throw new Error('Versi kunci enkripsi harus 1-255');
    }
    for (const [v, key] of Object.entries(keys)) {
      if (key.length !== KEY_LEN) throw new Error(`Kunci enkripsi versi ${v} harus 32 byte`);
      this.keys.set(Number(v), key);
    }
    if (!this.keys.has(activeVersion)) throw new Error('Kunci enkripsi aktif tidak tersedia');
  }

  /** Membuat dari variabel lingkungan; `oldKeys` berformat "versi:base64,versi:base64". */
  static fromConfig(activeVersion: number, activeKeyB64: string, oldKeys = ''): FieldCipher {
    const keys: Record<number, Buffer> = {};
    for (const part of oldKeys.split(',').map((s) => s.trim()).filter(Boolean)) {
      const idx = part.indexOf(':');
      if (idx < 1) throw new Error('Format FIELD_ENC_OLD_KEYS tidak sah');
      keys[Number(part.slice(0, idx))] = Buffer.from(part.slice(idx + 1), 'base64');
    }
    keys[activeVersion] = Buffer.from(activeKeyB64, 'base64');
    return new FieldCipher(activeVersion, keys);
  }

  encrypt(plaintext: string): Buffer {
    return this.encryptBytes(Buffer.from(plaintext, 'utf8'));
  }

  decrypt(payload: Buffer): string {
    return this.decryptBytes(payload).toString('utf8');
  }

  /** Enkripsi data biner (mis. isi berkas) dengan format yang sama seperti kolom. */
  encryptBytes(data: Buffer): Buffer {
    const key = this.keys.get(this.activeVersion)!;
    const iv = randomBytes(IV_LEN);
    const cipher = createCipheriv('aes-256-gcm', key, iv);
    const ct = Buffer.concat([cipher.update(data), cipher.final()]);
    return Buffer.concat([Buffer.from([this.activeVersion]), iv, cipher.getAuthTag(), ct]);
  }

  decryptBytes(payload: Buffer): Buffer {
    if (payload.length < 1 + IV_LEN + TAG_LEN) throw new Error('Data terenkripsi rusak');
    const version = payload[0]!;
    const key = this.keys.get(version);
    if (!key) throw new Error(`Kunci enkripsi versi ${version} tidak tersedia`);
    const iv = payload.subarray(1, 1 + IV_LEN);
    const tag = payload.subarray(1 + IV_LEN, 1 + IV_LEN + TAG_LEN);
    const ct = payload.subarray(1 + IV_LEN + TAG_LEN);
    const decipher = createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(ct), decipher.final()]);
  }

  encryptNullable(v: string | null | undefined): Buffer | null {
    return v == null ? null : this.encrypt(v);
  }

  decryptNullable(v: Buffer | null | undefined): string | null {
    return v == null ? null : this.decrypt(v);
  }

  /** Versi kunci yang dipakai sebuah nilai (untuk tugas rotasi). */
  static versionOf(payload: Buffer): number {
    return payload[0]!;
  }
}
