import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

export const SESSION_COOKIE = 'etg_session';
export const CSRF_HEADER = 'x-csrf-token';

/** Token CSRF terikat sesi: HMAC(SESSION_SECRET, token sesi). Tidak perlu disimpan. */
export function csrfTokenFor(secret: string, sessionToken: string): string {
  return createHmac('sha256', secret).update(`csrf:${sessionToken}`).digest('base64url');
}

export function verifyCsrfToken(secret: string, sessionToken: string, provided: string): boolean {
  const expected = Buffer.from(csrfTokenFor(secret, sessionToken));
  const given = Buffer.from(provided);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

export function hashSessionToken(token: string): Buffer {
  return createHash('sha256').update(token).digest();
}
