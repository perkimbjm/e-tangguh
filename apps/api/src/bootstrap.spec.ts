import { describe, expect, it } from 'vitest';
import { trustProxySetting } from './bootstrap';

describe('trustProxySetting', () => {
  it('bawaan loopback; angka menjadi jumlah lompatan; subnet diteruskan', () => {
    expect(trustProxySetting(undefined)).toBe('loopback');
    expect(trustProxySetting(' ')).toBe('loopback');
    expect(trustProxySetting('1')).toBe(1);
    expect(trustProxySetting('uniquelocal')).toBe('uniquelocal');
    expect(trustProxySetting('172.30.0.0/24')).toBe('172.30.0.0/24');
  });
  it('menolak true karena header X-Forwarded-For dapat dipalsukan', () => {
    expect(() => trustProxySetting('true')).toThrow('tidak diizinkan');
  });
});
