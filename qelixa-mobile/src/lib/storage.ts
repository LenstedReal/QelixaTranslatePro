import AsyncStorage from '@react-native-async-storage/async-storage';
import type { GlossaryEntry } from './glossary';
import { sanitizeGlossary, sanitizeHistory, sanitizeSettings, type HistoryItem, type Settings } from './model';

export * from './model';

const KEYS = {
  settings: 'qelixa.settings.v1',
  history: 'qelixa.history.v1',
  glossary: 'qelixa.glossary.v1',
} as const;

async function readJson<T>(key: string, fallback: T): Promise<T> {
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

async function writeJson(key: string, value: unknown): Promise<void> {
  try {
    await AsyncStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage full or unavailable: keep the in-memory state, nothing else to do.
  }
}

export async function loadAll(): Promise<{ settings: Settings; history: HistoryItem[]; glossary: GlossaryEntry[] }> {
  const [settings, history, glossary] = await Promise.all([
    readJson<unknown>(KEYS.settings, {}),
    readJson<unknown>(KEYS.history, []),
    readJson<unknown>(KEYS.glossary, []),
  ]);
  return {
    settings: sanitizeSettings(settings),
    history: sanitizeHistory(history),
    glossary: sanitizeGlossary(glossary),
  };
}

export const saveSettings = (s: Settings) => writeJson(KEYS.settings, s);
export const saveHistory = (h: HistoryItem[]) => writeJson(KEYS.history, h);
export const saveGlossary = (g: GlossaryEntry[]) => writeJson(KEYS.glossary, g);


/** Deletes every Qelixa key from the phone's storage ("Tüm verilerimi sil"). */
export async function clearStoredData(): Promise<void> {
  try {
    const keys = await AsyncStorage.getAllKeys();
    const ours = keys.filter((k) => k.startsWith('qelixa.'));
    if (ours.length) await AsyncStorage.multiRemove(ours);
  } catch {
    // fall back to removing the known keys one by one
    await Promise.all(Object.values(KEYS).map((k) => AsyncStorage.removeItem(k).catch(() => undefined)));
  }
}
