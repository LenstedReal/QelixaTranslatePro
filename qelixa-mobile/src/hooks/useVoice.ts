import { useCallback, useEffect, useRef, useState } from 'react';
import { useUI } from '../components/overlays';
import { tapFeedback } from '../lib/haptics';
import { captureText, type OcrSource } from '../lib/ocr';
import { openAppSettings, stt, type SttSnapshot } from '../lib/stt';
import { FALLBACK_MESSAGES, tts, type FallbackReason, type TtsSnapshot } from '../lib/tts';
import { useApp } from '../state/AppState';

/** Read-aloud with the user's voice settings; shows each fallback reason once per app session. */
const shownFallbacks = new Set<string>();

export function useSpeaker() {
  const app = useApp();
  const ui = useUI();
  const [snap, setSnap] = useState<TtsSnapshot>(tts.snapshot);
  useEffect(() => tts.subscribe(setSnap), []);

  const cloudAvailable = !!app.apiUrl && app.server?.features?.speak !== false;
  const cloud = app.settings.ttsEngine === 'cloud' && cloudAvailable;

  const speak = useCallback(
    (key: string, text: string, lang: string) => {
      if (tts.isActive(key)) {
        tts.stop();
        return;
      }
      if (stt.snapshot.status !== 'idle') stt.abort();
      void tts.speak({
        key,
        text,
        lang,
        config: { baseUrl: app.apiUrl, appKey: app.appKey, cloud, gender: app.settings.voiceGender, rate: app.settings.speechRate },
        onFallback: (reason: FallbackReason) => {
          const msg = FALLBACK_MESSAGES[reason] ?? FALLBACK_MESSAGES.DEFAULT ?? '';
          if (reason === 'NOT_CONFIGURED') void app.refreshServer();
          if (msg && !shownFallbacks.has(reason)) {
            shownFallbacks.add(reason);
            ui.toast(msg);
          }
        },
      });
    },
    [app, cloud, ui],
  );

  return {
    snap,
    speak,
    stop: tts.stop,
    cloud,
    isActive: (key: string) => snap.key === key && snap.status !== 'idle',
    isLoading: (key: string) => snap.key === key && snap.status === 'loading',
  };
}

export function useSttSnapshot(): SttSnapshot {
  const [snap, setSnap] = useState<SttSnapshot>(stt.snapshot);
  useEffect(() => stt.subscribe(setSnap), []);
  return snap;
}

/**
 * Starts dictation and explains permission problems. Returns false when listening could not start.
 */
export function useDictation(owner: string) {
  const ui = useUI();
  const app = useApp();
  const snap = useSttSnapshot();
  const glossaryRef = useRef<string[]>([]);
  glossaryRef.current = app.glossary.map((g) => g.sourceTerm);

  const start = useCallback(
    async (lang: string, handlers: { onPartial?: (t: string) => void; onFinal: (t: string) => void; onError?: (m: string) => void }) => {
      tapFeedback();
      const res = await stt.start({
        owner,
        lang,
        contextual: glossaryRef.current,
        onPartial: handlers.onPartial,
        onFinal: (t) => {
          tapFeedback();
          handlers.onFinal(t);
        },
        onError: (m) => (handlers.onError ? handlers.onError(m) : ui.toast(m)),
      });
      if (res === 'started') return true;
      if (res === 'blocked') {
        const go = await ui.confirm({
          title: 'Mikrofon izni kapalı',
          message: 'Sesle yazma ve sesli sohbet için telefon ayarlarından Qelixa’ya mikrofon izni verin.',
          confirmText: 'Ayarları aç',
        });
        if (go) openAppSettings();
      } else if (res === 'denied') ui.toast('Mikrofon izni verilmedi. Sesle yazmak için izin gerekiyor.');
      else if (res === 'unavailable')
        ui.toast('Bu telefonda konuşma tanıma servisi yok. Android’de Google uygulamasını yükleyip güncelleyin.');
      else ui.toast('Mikrofon başlatılamadı. Tekrar deneyin.');
      return false;
    },
    [owner, ui],
  );

  return {
    snap,
    listening: snap.owner === owner && snap.status !== 'idle',
    start,
    stop: () => stt.stop(),
    abort: () => stt.abort(),
  };
}

/** Camera / gallery → text, with permission guidance. Resolves to the text or null. */
export function useCapture() {
  const ui = useUI();
  const [busy, setBusy] = useState<OcrSource | null>(null);
  const capture = useCallback(
    async (source: OcrSource): Promise<string | null> => {
      tts.stop();
      setBusy(source);
      try {
        const res = await captureText(source);
        if (res.ok) return res.text;
        if (res.reason === 'blocked') {
          const go = await ui.confirm({ title: 'Kamera izni kapalı', message: res.message, confirmText: 'Ayarları aç' });
          if (go) openAppSettings();
        } else if (res.reason !== 'cancelled') ui.toast(res.message);
        return null;
      } finally {
        setBusy(null);
      }
    },
    [ui],
  );
  return { capture, busy };
}
