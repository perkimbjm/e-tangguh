import type { INestApplication } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import type { Express } from 'express';

export const API_PREFIX = 'api/v1';

/**
 * Nilai `trust proxy` Express dari TRUST_PROXY: angka = jumlah lompatan proxy, selain itu daftar
 * alamat/subnet atau nama bawaan Express (`loopback`, `uniquelocal`). Bawaan `loopback`.
 * Proxy yang dipercaya menentukan req.ip untuk audit dan batas laju; jangan isi `true`.
 */
export function trustProxySetting(v: string | undefined): string | number {
  const t = (v ?? '').trim();
  if (!t) return 'loopback';
  if (/^\d+$/.test(t)) return Number(t);
  if (t === 'true') throw new Error('TRUST_PROXY=true tidak diizinkan; sebutkan subnet proxy');
  return t;
}

/** Konfigurasi bersama untuk server dan uji integrasi. */
export function configureApp(app: INestApplication): INestApplication {
  app.setGlobalPrefix(API_PREFIX);
  app.use(cookieParser());
  const http = app.getHttpAdapter().getInstance() as Express;
  http.disable('x-powered-by');
  // Di belakang reverse proxy (Caddy/nginx) agar req.ip berisi IP klien untuk audit dan batas laju.
  http.set('trust proxy', trustProxySetting(process.env.TRUST_PROXY));
  http.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'same-origin');
    res.setHeader('X-Frame-Options', 'DENY');
    next();
  });
  return app;
}
