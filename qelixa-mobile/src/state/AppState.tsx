import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { checkHealth, type HealthResult } from '../lib/api';
import type { GlossaryEntry } from '../lib/glossary';
import { normalizeApiUrl } from '../lib/validation';
import { clearAudioCache } from '../lib/tts';
import {
  capHistory,
  clearStoredData,
  DEFAULT_SETTINGS,
  loadAll,
  newId,
  saveGlossary,
  saveHistory,
  saveSettings,
  type HistoryItem,
  type Settings,
} from '../lib/storage';

/** Build-time default (GitHub Actions secret/variable → EXPO_PUBLIC_QELIXA_API_URL). */
const BUILD_API_URL = process.env.EXPO_PUBLIC_QELIXA_API_URL ?? '';
const BUILD_APP_KEY = process.env.EXPO_PUBLIC_QELIXA_APP_KEY ?? '';

export interface Draft {
  sourceLang: string;
  targetLang: string;
  text: string;
  result: string;
  resultFor: string; // the source text the current result belongs to
  resultSource: string; // resolved source language of the current result (auto → detected)
  recordId: string | null;
  /** One-shot request from another screen (e.g. Tools › Camera) for the home screen to act on. */
  intent: { kind: 'dictate' | 'camera' | 'library'; at: number } | null;
}

interface AppStateValue {
  ready: boolean;
  settings: Settings;
  updateSettings: (patch: Partial<Settings>) => void;
  apiUrl: string | null;
  apiUrlSource: 'settings' | 'build' | 'none';
  appKey: string;
  /** What the configured server offers (engines, Microsoft voice, URL tool). null until checked. */
  server: HealthResult | null;
  /** True once the first (warm-up) server check has finished — the splash screen waits for it. */
  serverChecked: boolean;
  refreshServer: (opts?: { warm?: boolean }) => Promise<HealthResult | null>;
  history: HistoryItem[];
  addHistory: (item: Omit<HistoryItem, 'id' | 'createdAt'>) => HistoryItem;
  toggleFavorite: (id: string) => boolean;
  removeHistory: (id: string) => void;
  clearHistory: (keepFavorites: boolean) => void;
  glossary: GlossaryEntry[];
  upsertGlossary: (entry: Omit<GlossaryEntry, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }) => void;
  removeGlossary: (id: string) => void;
  importGlossary: (rows: Array<Omit<GlossaryEntry, 'id' | 'createdAt' | 'updatedAt'>>) => number;
  draft: Draft;
  setDraft: (patch: Partial<Draft>) => void;
  /** Deletes all data on this phone (history, saved, glossary, settings, audio cache). */
  wipeAll: () => Promise<void>;
}

const Ctx = createContext<AppStateValue | null>(null);

export function AppStateProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [glossary, setGlossary] = useState<GlossaryEntry[]>([]);
  const [draft, setDraftState] = useState<Draft>({
    sourceLang: DEFAULT_SETTINGS.defaultSource,
    targetLang: DEFAULT_SETTINGS.defaultTarget,
    text: '',
    result: '',
    resultFor: '',
    resultSource: '',
    recordId: null,
    intent: null,
  });
  const historyRef = useRef<HistoryItem[]>([]);
  historyRef.current = history;

  useEffect(() => {
    let alive = true;
    loadAll().then((data) => {
      if (!alive) return;
      setSettings(data.settings);
      setHistory(data.history);
      setGlossary(data.glossary);
      setDraftState((d) => ({ ...d, sourceLang: data.settings.defaultSource, targetLang: data.settings.defaultTarget }));
      setReady(true);
    });
    return () => {
      alive = false;
    };
  }, []);

  const updateSettings = useCallback((patch: Partial<Settings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      void saveSettings(next);
      return next;
    });
  }, []);

  const commitHistory = useCallback((next: HistoryItem[]) => {
    const capped = capHistory(next);
    historyRef.current = capped;
    setHistory(capped);
    void saveHistory(capped);
  }, []);

  const addHistory = useCallback(
    (item: Omit<HistoryItem, 'id' | 'createdAt'>) => {
      const full: HistoryItem = { ...item, id: newId(), createdAt: Date.now() };
      commitHistory([full, ...historyRef.current]);
      return full;
    },
    [commitHistory],
  );

  const toggleFavorite = useCallback(
    (id: string) => {
      let fav = false;
      commitHistory(
        historyRef.current.map((h) => {
          if (h.id !== id) return h;
          fav = !h.favorite;
          return { ...h, favorite: fav };
        }),
      );
      return fav;
    },
    [commitHistory],
  );

  const removeHistory = useCallback(
    (id: string) => commitHistory(historyRef.current.filter((h) => h.id !== id)),
    [commitHistory],
  );

  const clearHistory = useCallback(
    (keepFavorites: boolean) => commitHistory(keepFavorites ? historyRef.current.filter((h) => h.favorite) : []),
    [commitHistory],
  );

  const upsertGlossary = useCallback<AppStateValue['upsertGlossary']>((entry) => {
    setGlossary((prev) => {
      const now = Date.now();
      const existing = entry.id ? prev.find((g) => g.id === entry.id) : undefined;
      const record: GlossaryEntry = {
        id: existing?.id ?? newId(),
        sourceTerm: entry.sourceTerm.trim(),
        targetTerm: entry.targetTerm.trim(),
        sourceLang: entry.sourceLang.toLowerCase(),
        targetLang: entry.targetLang.toLowerCase(),
        category: entry.category,
        note: entry.note.trim(),
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
      };
      const next = existing ? prev.map((g) => (g.id === record.id ? record : g)) : [record, ...prev];
      void saveGlossary(next);
      return next;
    });
  }, []);

  const removeGlossary = useCallback((id: string) => {
    setGlossary((prev) => {
      const next = prev.filter((g) => g.id !== id);
      void saveGlossary(next);
      return next;
    });
  }, []);

  const importGlossary = useCallback<AppStateValue['importGlossary']>((rows) => {
    const now = Date.now();
    const records = rows.map((r, i) => ({ ...r, id: newId(), createdAt: now + i, updatedAt: now + i }));
    setGlossary((prev) => {
      const next = [...records, ...prev];
      void saveGlossary(next);
      return next;
    });
    return records.length;
  }, []);

  const setDraft = useCallback((patch: Partial<Draft>) => setDraftState((d) => ({ ...d, ...patch })), []);

  const wipeAll = useCallback(async () => {
    clearAudioCache();
    await clearStoredData();
    historyRef.current = [];
    setHistory([]);
    setGlossary([]);
    setSettings(DEFAULT_SETTINGS);
    setDraftState({
      sourceLang: DEFAULT_SETTINGS.defaultSource,
      targetLang: DEFAULT_SETTINGS.defaultTarget,
      text: '',
      result: '',
      resultFor: '',
      resultSource: '',
      recordId: null,
      intent: null,
    });
  }, []);

  const fromSettings = normalizeApiUrl(settings.apiUrl);
  const fromBuild = normalizeApiUrl(BUILD_API_URL);
  const apiUrl = fromSettings ?? fromBuild;
  const apiUrlSource: AppStateValue['apiUrlSource'] = fromSettings ? 'settings' : fromBuild ? 'build' : 'none';

  const [server, setServer] = useState<HealthResult | null>(null);
  const [serverChecked, setServerChecked] = useState(false);
  const serverFor = useRef<string | null>(null);
  const refreshServer = useCallback(
    async (opts?: { warm?: boolean }) => {
      const url = apiUrl;
      serverFor.current = url;
      if (!url) {
        setServer(null);
        return null;
      }
      const h = await checkHealth(url, fetch, { warm: opts?.warm });
      if (serverFor.current !== url) return null;
      // Keep the last good answer when the network is briefly gone.
      setServer((prev) => (h.ok || !prev?.ok ? h : prev));
      return h;
    },
    [apiUrl],
  );
  useEffect(() => {
    if (!ready) return;
    setServer(null);
    // First check also wakes the (free, sleeping) voice service while the splash screen plays.
    void refreshServer({ warm: true }).finally(() => setServerChecked(true));
  }, [ready, refreshServer]);

  const value = useMemo<AppStateValue>(
    () => ({
      ready,
      settings,
      updateSettings,
      apiUrl,
      apiUrlSource,
      appKey: BUILD_APP_KEY,
      server,
      serverChecked,
      refreshServer,
      history,
      addHistory,
      toggleFavorite,
      removeHistory,
      clearHistory,
      glossary,
      upsertGlossary,
      removeGlossary,
      importGlossary,
      draft,
      setDraft,
      wipeAll,
    }),
    [ready, settings, updateSettings, apiUrl, apiUrlSource, server, serverChecked, refreshServer, history, addHistory, toggleFavorite, removeHistory, clearHistory, glossary, upsertGlossary, removeGlossary, importGlossary, draft, setDraft, wipeAll],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useApp(): AppStateValue {
  const v = useContext(Ctx);
  if (!v) throw new Error('useApp must be used inside AppStateProvider');
  return v;
}
