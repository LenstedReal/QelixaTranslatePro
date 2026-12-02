/**
 * Languages offered in the UI. Every code here is an ISO 639-1 code supported by
 * Meta M2M100 1.2B (@cf/meta/m2m100-1.2b) and Microsoft Translator. "auto" is resolved
 * by the server (Microsoft) when available, otherwise on-device by detectLanguage().
 */
export interface Language {
  code: string;
  name: string; // Turkish display name
  native: string;
  locale: string; // BCP-47 tag used for speech recognition and the phone's own voice
  rtl?: boolean;
}

export const MODEL_ID = '@cf/meta/m2m100-1.2b';
export const AUTO = 'auto';

export const LANGUAGES: readonly Language[] = [
  { code: 'tr', name: 'Türkçe', native: 'Türkçe', locale: 'tr-TR' },
  { code: 'en', name: 'İngilizce', native: 'English', locale: 'en-US' },
  { code: 'de', name: 'Almanca', native: 'Deutsch', locale: 'de-DE' },
  { code: 'fr', name: 'Fransızca', native: 'Français', locale: 'fr-FR' },
  { code: 'es', name: 'İspanyolca', native: 'Español', locale: 'es-ES' },
  { code: 'it', name: 'İtalyanca', native: 'Italiano', locale: 'it-IT' },
  { code: 'pt', name: 'Portekizce', native: 'Português', locale: 'pt-BR' },
  { code: 'nl', name: 'Felemenkçe', native: 'Nederlands', locale: 'nl-NL' },
  { code: 'ru', name: 'Rusça', native: 'Русский', locale: 'ru-RU' },
  { code: 'uk', name: 'Ukraynaca', native: 'Українська', locale: 'uk-UA' },
  { code: 'pl', name: 'Lehçe', native: 'Polski', locale: 'pl-PL' },
  { code: 'el', name: 'Yunanca', native: 'Ελληνικά', locale: 'el-GR' },
  { code: 'sv', name: 'İsveççe', native: 'Svenska', locale: 'sv-SE' },
  { code: 'az', name: 'Azerbaycanca', native: 'Azərbaycan', locale: 'az-AZ' },
  { code: 'ar', name: 'Arapça', native: 'العربية', locale: 'ar-SA', rtl: true },
  { code: 'fa', name: 'Farsça', native: 'فارسی', locale: 'fa-IR', rtl: true },
  { code: 'hi', name: 'Hintçe', native: 'हिन्दी', locale: 'hi-IN' },
  { code: 'ja', name: 'Japonca', native: '日本語', locale: 'ja-JP' },
  { code: 'ko', name: 'Korece', native: '한국어', locale: 'ko-KR' },
  { code: 'zh', name: 'Çince', native: '中文', locale: 'zh-CN' },
];

const BY_CODE = new Map(LANGUAGES.map((l) => [l.code, l]));

export function normalizeCode(code: string): string {
  return code.trim().toLowerCase();
}

export function isSupported(code: string): boolean {
  return BY_CODE.has(normalizeCode(code));
}

export function getLanguage(code: string): Language | undefined {
  return BY_CODE.get(normalizeCode(code));
}

export function languageName(code: string): string {
  if (normalizeCode(code) === AUTO) return 'Otomatik algıla';
  return getLanguage(code)?.name ?? code.toUpperCase();
}

export function shortCode(code: string): string {
  return normalizeCode(code) === AUTO ? 'OTO' : normalizeCode(code).toUpperCase();
}

/** BCP-47 locale for speech (recognition and device voice). Falls back to the bare code. */
export function speechLocale(code: string): string {
  return getLanguage(code)?.locale ?? normalizeCode(code);
}

export function isRtl(code: string): boolean {
  return getLanguage(code)?.rtl === true;
}
