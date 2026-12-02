/**
 * Speech-to-text controller (one recognition at a time, app-wide), on top of
 * expo-speech-recognition: Android SpeechRecognizer / iOS SFSpeechRecognizer.
 * Live (partial) results stream to the UI; the final text is delivered once on "end".
 */
import { ExpoSpeechRecognitionModule as Recognizer } from 'expo-speech-recognition';
import { Linking } from 'react-native';
import { speechLocale } from './languages';
import { tts } from './tts';
import { sttErrorMessage } from './voice';

export type SttStatus = 'idle' | 'starting' | 'listening' | 'stopping';
export type StartProblem = 'denied' | 'blocked' | 'unavailable' | 'error';

export interface SttSnapshot {
  status: SttStatus;
  /** Who started the current session (e.g. "home", "conversation-a"). */
  owner: string | null;
  partial: string;
  lang: string | null;
}

export interface StartOptions {
  owner: string;
  lang: string;
  /** Words the recognizer should expect (e.g. glossary terms). */
  contextual?: string[];
  onPartial?: (text: string) => void;
  onFinal: (text: string) => void;
  onError: (message: string) => void;
  onEnd?: () => void;
}

interface Session extends StartOptions {
  id: number;
  final: string;
  partial: string;
  error: string | null;
}

const MAX_LISTEN_MS = 60000;

export async function micPermission(request: boolean): Promise<'granted' | 'denied' | 'blocked'> {
  try {
    const cur = await Recognizer.getPermissionsAsync();
    if (cur.granted) return 'granted';
    if (!request) return cur.canAskAgain ? 'denied' : 'blocked';
    if (!cur.canAskAgain) return 'blocked';
    const r = await Recognizer.requestPermissionsAsync();
    if (r.granted) return 'granted';
    return r.canAskAgain ? 'denied' : 'blocked';
  } catch {
    return 'denied';
  }
}

export function openAppSettings(): void {
  void Linking.openSettings().catch(() => undefined);
}

class SttController {
  private snap: SttSnapshot = { status: 'idle', owner: null, partial: '', lang: null };
  private listeners = new Set<(s: SttSnapshot) => void>();
  private session: Session | null = null;
  private seq = 0;
  private subscribed = false;
  private watchdog: ReturnType<typeof setTimeout> | null = null;

  get snapshot(): SttSnapshot {
    return this.snap;
  }

  subscribe(fn: (s: SttSnapshot) => void): () => void {
    this.listeners.add(fn);
    fn(this.snap);
    return () => {
      this.listeners.delete(fn);
    };
  }

  private set(patch: Partial<SttSnapshot>) {
    this.snap = { ...this.snap, ...patch };
    for (const l of this.listeners) l(this.snap);
  }

  available(): boolean {
    try {
      return Recognizer.isRecognitionAvailable();
    } catch {
      return false;
    }
  }

  private listen() {
    if (this.subscribed) return;
    this.subscribed = true;
    Recognizer.addListener('start', () => {
      if (this.session) this.set({ status: 'listening' });
    });
    Recognizer.addListener('result', (ev) => {
      const s = this.session;
      if (!s) return;
      const text = ev.results[0]?.transcript ?? '';
      if (ev.isFinal) s.final = text;
      else {
        s.partial = text;
        s.onPartial?.(text);
        this.set({ partial: text });
      }
    });
    Recognizer.addListener('nomatch', () => {
      if (this.session) this.session.error = this.session.error ?? 'nomatch';
    });
    Recognizer.addListener('error', (ev) => {
      if (this.session) this.session.error = ev.error;
    });
    Recognizer.addListener('end', () => this.finishSession());
  }

  private finishSession() {
    const s = this.session;
    if (this.watchdog) clearTimeout(this.watchdog);
    this.watchdog = null;
    if (!s) return;
    this.session = null;
    this.set({ status: 'idle', owner: null, partial: '', lang: null });
    const text = (s.final || s.partial).trim();
    if (text) s.onFinal(text);
    else {
      const msg = sttErrorMessage(s.error ?? 'no-speech');
      if (msg) s.onError(msg);
    }
    s.onEnd?.();
  }

  /** Starts listening. Resolves to "started" or the reason it could not start. */
  async start(opts: StartOptions): Promise<'started' | StartProblem> {
    if (this.session) this.abort();
    tts.stop(); // never record our own read-aloud
    if (!this.available()) return 'unavailable';
    const perm = await micPermission(true);
    if (perm !== 'granted') return perm;
    this.listen();
    const s: Session = { ...opts, id: ++this.seq, final: '', partial: '', error: null };
    this.session = s;
    this.set({ status: 'starting', owner: opts.owner, partial: '', lang: opts.lang });
    try {
      Recognizer.start({
        lang: speechLocale(opts.lang),
        interimResults: true,
        continuous: false,
        maxAlternatives: 1,
        addsPunctuation: true,
        iosTaskHint: 'dictation',
        contextualStrings: (opts.contextual ?? []).filter(Boolean).slice(0, 100),
      });
    } catch {
      this.session = null;
      this.set({ status: 'idle', owner: null, partial: '', lang: null });
      return 'error';
    }
    const id = s.id;
    this.watchdog = setTimeout(() => {
      if (this.session?.id !== id) return;
      if (this.snap.status === 'starting') {
        // The recognizer never started: report and reset.
        s.error = s.error ?? 'client';
        try {
          Recognizer.abort();
        } catch {
          /* ignore */
        }
        this.finishSession();
      } else this.stop();
    }, this.snap.status === 'starting' ? 8000 : MAX_LISTEN_MS);
    return 'started';
  }

  /** Stops listening and delivers what was heard so far. */
  stop(): void {
    if (!this.session) return;
    this.set({ status: 'stopping' });
    try {
      Recognizer.stop();
    } catch {
      this.finishSession();
    }
  }

  /** Cancels without delivering a result. */
  abort(): void {
    const s = this.session;
    if (!s) return;
    s.final = '';
    s.partial = '';
    s.error = 'aborted';
    s.onFinal = () => undefined;
    s.onError = () => undefined;
    try {
      Recognizer.abort();
    } catch {
      this.finishSession();
    }
  }

  isOwner(owner: string): boolean {
    return this.snap.owner === owner && this.snap.status !== 'idle';
  }
}

export const stt = new SttController();
