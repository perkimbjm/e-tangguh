import { describe, expect, it } from 'vitest';
import { sanitizeDetail } from './audit.service';

describe('sanitizeDetail', () => {
  it('membuang kunci sensitif di semua tingkat', () => {
    const out = sanitizeDetail({
      nik: '6371010101900001',
      no_kk: 'x',
      alamat: 'Jl. A',
      nested: { nikHash: 'x', special_needs: 'y', ok: 1, password: 'p' },
      route: '/api/v1/x',
    });
    expect(out).toEqual({ nested: { ok: 1 }, route: '/api/v1/x' });
  });

  it('menyamarkan string berisi 16 digit', () => {
    expect(sanitizeDetail({ q: 'cari 6371010101900001' })).toEqual({ q: '[disamarkan]' });
  });

  it('null bila tanpa detail', () => {
    expect(sanitizeDetail(undefined)).toBeNull();
  });
});
