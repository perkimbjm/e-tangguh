import { RECAP_FORMS, type RecapFormCode } from './types';

const SEP = '~';

function b64url(s: string): string {
  const bytes = new TextEncoder().encode(s);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromB64url(s: string): string {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
}

/** `cell_key` = base64url("formCode~rowKey~colKey"); aman dipakai di URL, tanpa data pribadi. */
export function encodeCellKey(formCode: RecapFormCode, rowKey: string, colKey: string): string {
  return b64url([formCode, rowKey, colKey].join(SEP));
}

export function decodeCellKey(key: string): { formCode: RecapFormCode; rowKey: string; colKey: string } | null {
  if (!/^[A-Za-z0-9_-]{1,300}$/.test(key)) return null;
  let parts: string[];
  try {
    parts = fromB64url(key).split(SEP);
  } catch {
    return null;
  }
  if (parts.length !== 3 || !(RECAP_FORMS as readonly string[]).includes(parts[0]!)) return null;
  return { formCode: parts[0] as RecapFormCode, rowKey: parts[1]!, colKey: parts[2]! };
}
