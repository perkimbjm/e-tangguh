import type { INestApplication } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import type { Express } from 'express';

export const API_PREFIX = 'api/v1';

/** Konfigurasi bersama untuk server dan uji integrasi. */
export function configureApp(app: INestApplication): INestApplication {
  app.setGlobalPrefix(API_PREFIX);
  app.use(cookieParser());
  const http = app.getHttpAdapter().getInstance() as Express;
  http.disable('x-powered-by');
  // Di belakang reverse proxy (nginx) agar req.ip berisi IP klien untuk audit dan batas laju.
  http.set('trust proxy', 'loopback');
  http.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'same-origin');
    res.setHeader('X-Frame-Options', 'DENY');
    next();
  });
  return app;
}
