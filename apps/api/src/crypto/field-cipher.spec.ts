import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { FieldCipher } from './field-cipher';

const k1 = randomBytes(32);
const k2 = randomBytes(32);

describe('FieldCipher', () => {
  it('enkripsi lalu dekripsi menghasilkan teks semula', () => {
    const c = new FieldCipher(1, { 1: k1 });
    const nik = '6371010101900001';
    const enc = c.encrypt(nik);
    expect(enc.includes(Buffer.from(nik))).toBe(false);
    expect(c.decrypt(enc)).toBe(nik);
  });

  it('format: versi | iv(12) | tag(16) | ciphertext', () => {
    const c = new FieldCipher(7, { 7: k1 });
    const enc = c.encrypt('abc');
    expect(enc[0]).toBe(7);
    expect(enc.length).toBe(1 + 12 + 16 + 3);
    expect(FieldCipher.versionOf(enc)).toBe(7);
  });

  it('iv acak: dua enkripsi nilai sama berbeda', () => {
    const c = new FieldCipher(1, { 1: k1 });
    expect(c.encrypt('x').equals(c.encrypt('x'))).toBe(false);
  });

  it('mendukung teks Unicode', () => {
    const c = new FieldCipher(1, { 1: k1 });
    expect(c.decrypt(c.encrypt('Jl. Ahmad Yani Km. 2 — RT 03'))).toBe('Jl. Ahmad Yani Km. 2 — RT 03');
  });

  it('menolak data yang diubah (tag GCM)', () => {
    const c = new FieldCipher(1, { 1: k1 });
    const enc = c.encrypt('6371010101900001');
    enc[enc.length - 1] = enc[enc.length - 1]! ^ 0xff;
    expect(() => c.decrypt(enc)).toThrow();
  });

  it('rotasi: data versi lama tetap terbaca, data baru memakai versi aktif', () => {
    const old = new FieldCipher(1, { 1: k1 });
    const legacy = old.encrypt('lama');
    const rotated = new FieldCipher(2, { 1: k1, 2: k2 });
    expect(rotated.decrypt(legacy)).toBe('lama');
    expect(FieldCipher.versionOf(rotated.encrypt('baru'))).toBe(2);
  });

  it('menolak versi kunci yang tidak tersedia dan data terlalu pendek', () => {
    const a = new FieldCipher(1, { 1: k1 });
    const b = new FieldCipher(2, { 2: k2 });
    expect(() => a.decrypt(b.encrypt('x'))).toThrow(/versi 2/);
    expect(() => a.decrypt(Buffer.alloc(5))).toThrow(/rusak/);
  });

  it('memvalidasi konfigurasi', () => {
    expect(() => new FieldCipher(1, { 1: Buffer.alloc(16) })).toThrow(/32 byte/);
    expect(() => new FieldCipher(2, { 1: k1 })).toThrow(/aktif/);
    expect(() => new FieldCipher(0, { 0: k1 })).toThrow();
  });

  it('fromConfig membaca kunci lama', () => {
    const c = FieldCipher.fromConfig(2, k2.toString('base64'), `1:${k1.toString('base64')}`);
    const legacy = new FieldCipher(1, { 1: k1 }).encrypt('x');
    expect(c.decrypt(legacy)).toBe('x');
    expect(() => FieldCipher.fromConfig(1, k1.toString('base64'), 'rusak')).toThrow();
  });

  it('nullable', () => {
    const c = new FieldCipher(1, { 1: k1 });
    expect(c.encryptNullable(null)).toBeNull();
    expect(c.decryptNullable(undefined)).toBeNull();
    expect(c.decryptNullable(c.encryptNullable('a'))).toBe('a');
  });

  it('mengenkripsi data biner (isi berkas) bolak-balik dan menolak isi yang diubah', () => {
    const c = new FieldCipher(1, { 1: k1 });
    const data = Buffer.from([0x50, 0x4b, 0x03, 0x04, 0, 1, 2, 255]);
    const enc = c.encryptBytes(data);
    expect(enc.subarray(0, 1)[0]).toBe(1);
    expect(enc.includes(data)).toBe(false);
    expect(c.decryptBytes(enc).equals(data)).toBe(true);
    enc.writeUInt8(enc.readUInt8(enc.length - 1) ^ 1, enc.length - 1);
    expect(() => c.decryptBytes(enc)).toThrow();
  });
});
