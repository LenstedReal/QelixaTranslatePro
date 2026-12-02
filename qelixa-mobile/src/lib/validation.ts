export const MAX_CHARS = 4000;

export type TextCheck =
  | { ok: true; text: string }
  | { ok: false; code: 'EMPTY_TEXT' | 'TEXT_TOO_LONG'; message: string };

/** Validates user text before it is sent to the translation API. */
export function checkText(raw: string, max = MAX_CHARS): TextCheck {
  const text = raw.trim();
  if (text.length === 0) {
    return { ok: false, code: 'EMPTY_TEXT', message: 'Çevirmek için bir metin yazın.' };
  }
  if (text.length > max) {
    return {
      ok: false,
      code: 'TEXT_TOO_LONG',
      message: `Metin en fazla ${max.toLocaleString('tr-TR')} karakter olabilir. Uzun metinler için Belge Çevirisi aracını kullanın.`,
    };
  }
  return { ok: true, text };
}

/** Normalises a user supplied API base URL. Returns null when it is not a usable http(s) URL. */
export function normalizeApiUrl(raw: string): string | null {
  const value = raw.trim().replace(/\/+$/, '');
  if (!value) return null;
  if (!/^https?:\/\/[^\s/]+/i.test(value)) return null;
  return value.replace(/\/v1\/translate$/i, '').replace(/\/v1$/i, '');
}
