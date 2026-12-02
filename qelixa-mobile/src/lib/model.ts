import type { GlossaryEntry } from './glossary';
import { AUTO, isSupported } from './languages';
import type { SpeechRate, TtsEngine, VoiceGender } from './voice';

export type { GlossaryEntry };

export type ThemeMode = 'dark' | 'light' | 'system';
export type AccentKey = 'red' | 'blue' | 'silver' | 'graphite';
export type FontScale = 90 | 100 | 115 | 130;

export interface Settings {
  theme: ThemeMode;
  accent: AccentKey;
  fontScale: FontScale;
  defaultSource: string;
  defaultTarget: string;
  autoCopy: boolean;
  saveHistory: boolean;
  useGlossary: boolean;
  /** Optional override of the build-time API URL (EXPO_PUBLIC_QELIXA_API_URL). */
  apiUrl: string;
  /** Read-aloud voice (Microsoft neural voices on the server, phone voice as fallback). */
  voiceGender: VoiceGender;
  speechRate: SpeechRate;
  ttsEngine: TtsEngine;
  /** Translate automatically after dictation or reading text from a photo. */
  autoTranslateInput: boolean;
  /** Conversation mode reads every translation aloud. */
  conversationAutoSpeak: boolean;
  /** The one-time "AI translations can contain mistakes" notice was acknowledged. */
  aiNoticeSeen: boolean;
}

export interface HistoryItem {
  id: string;
  source: string;
  translated: string;
  sourceLang: string;
  targetLang: string;
  createdAt: number;
  favorite: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  theme: 'dark',
  accent: 'red',
  fontScale: 100,
  defaultSource: 'en',
  defaultTarget: 'tr',
  autoCopy: false,
  saveHistory: true,
  useGlossary: true,
  apiUrl: '',
  voiceGender: 'female',
  speechRate: 'normal',
  ttsEngine: 'cloud',
  autoTranslateInput: true,
  conversationAutoSpeak: true,
  aiNoticeSeen: false,
};

export const MAX_HISTORY = 500;

export function newId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/** Keeps the newest MAX_HISTORY items; favourites are never dropped. */
export function capHistory(items: HistoryItem[], max = MAX_HISTORY): HistoryItem[] {
  if (items.length <= max) return items;
  const favorites = items.filter((i) => i.favorite);
  const rest = items.filter((i) => !i.favorite).slice(0, Math.max(0, max - favorites.length));
  const keep = new Set([...favorites, ...rest].map((i) => i.id));
  return items.filter((i) => keep.has(i.id));
}

export function formatDate(ts: number): string {
  const d = new Date(ts);
  const pad = (n: number) => String(n).padStart(2, '0');
  const months = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];
  return `${d.getDate()} ${months[d.getMonth()]} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

const THEMES: readonly ThemeMode[] = ['dark', 'light', 'system'];
const ACCENT_KEYS: readonly AccentKey[] = ['red', 'blue', 'silver', 'graphite'];
const SCALES: readonly FontScale[] = [90, 100, 115, 130];

/** Repairs settings read from storage (older versions, manual edits, corrupted values). */
export function sanitizeSettings(raw: unknown): Settings {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<Record<keyof Settings, unknown>>;
  const d = DEFAULT_SETTINGS;
  const bool = (v: unknown, def: boolean) => (typeof v === 'boolean' ? v : def);
  const src = typeof r.defaultSource === 'string' && (r.defaultSource === AUTO || isSupported(r.defaultSource)) ? r.defaultSource : d.defaultSource;
  const tgt = typeof r.defaultTarget === 'string' && isSupported(r.defaultTarget) ? r.defaultTarget : d.defaultTarget;
  return {
    theme: THEMES.includes(r.theme as ThemeMode) ? (r.theme as ThemeMode) : d.theme,
    accent: ACCENT_KEYS.includes(r.accent as AccentKey) ? (r.accent as AccentKey) : d.accent,
    fontScale: SCALES.includes(r.fontScale as FontScale) ? (r.fontScale as FontScale) : d.fontScale,
    defaultSource: src,
    defaultTarget: tgt === src ? (src === 'tr' ? 'en' : 'tr') : tgt,
    autoCopy: bool(r.autoCopy, d.autoCopy),
    saveHistory: bool(r.saveHistory, d.saveHistory),
    useGlossary: bool(r.useGlossary, d.useGlossary),
    apiUrl: typeof r.apiUrl === 'string' ? r.apiUrl : d.apiUrl,
    voiceGender: r.voiceGender === 'male' ? 'male' : 'female',
    speechRate: r.speechRate === 'slow' || r.speechRate === 'fast' ? r.speechRate : 'normal',
    ttsEngine: r.ttsEngine === 'device' ? 'device' : 'cloud',
    autoTranslateInput: bool(r.autoTranslateInput, d.autoTranslateInput),
    conversationAutoSpeak: bool(r.conversationAutoSpeak, d.conversationAutoSpeak),
    aiNoticeSeen: bool(r.aiNoticeSeen, d.aiNoticeSeen),
  };
}

export function sanitizeHistory(raw: unknown): HistoryItem[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter(
    (h): h is HistoryItem =>
      !!h &&
      typeof h === 'object' &&
      typeof (h as HistoryItem).id === 'string' &&
      typeof (h as HistoryItem).source === 'string' &&
      typeof (h as HistoryItem).translated === 'string' &&
      typeof (h as HistoryItem).sourceLang === 'string' &&
      typeof (h as HistoryItem).targetLang === 'string' &&
      typeof (h as HistoryItem).createdAt === 'number',
  ).map((h) => ({ ...h, favorite: h.favorite === true }));
}

export function sanitizeGlossary(raw: unknown): GlossaryEntry[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter(
    (g): g is GlossaryEntry =>
      !!g && typeof g === 'object' && typeof (g as GlossaryEntry).id === 'string' &&
      typeof (g as GlossaryEntry).sourceTerm === 'string' && typeof (g as GlossaryEntry).targetTerm === 'string' &&
      typeof (g as GlossaryEntry).sourceLang === 'string' && typeof (g as GlossaryEntry).targetLang === 'string',
  ).map((g) => ({
    ...g,
    category: g.category === 'phrase' || g.category === 'translation' ? g.category : 'word',
    note: typeof g.note === 'string' ? g.note : '',
    createdAt: typeof g.createdAt === 'number' ? g.createdAt : 0,
    updatedAt: typeof g.updatedAt === 'number' ? g.updatedAt : 0,
  }));
}
