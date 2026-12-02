/**
 * Read-aloud controller (one at a time, app-wide).
 *
 * Cloud path: text → ≤900-char chunks → Worker /v1/speak (Microsoft neural voice, MP3) → cached
 * file → expo-audio. The next chunk is downloaded while the current one plays, so long texts start
 * fast and play without gaps. If the server voice is unavailable (not configured, quota, offline,
 * playback error) the remaining text is read by the phone's own voice (expo-speech).
 */
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import { Directory, File, Paths } from 'expo-file-system';
import * as Speech from 'expo-speech';
import { speakText, type ApiErrorCode } from './api';
import { speechLocale } from './languages';
import { chunkText, hash32 } from './text';
import { RATE_DEVICE, RATE_PERCENT, TTS_CHUNK_CHARS, type SpeechRate, type VoiceGender } from './voice';

export type TtsStatus = 'idle' | 'loading' | 'playing';
export type FallbackReason = ApiErrorCode | 'PLAYBACK' | 'NO_DEVICE_VOICE';

export interface TtsSnapshot {
  status: TtsStatus;
  key: string | null;
  engine: 'cloud' | 'device' | null;
}

export interface TtsConfig {
  baseUrl: string | null;
  appKey: string;
  /** Try the Microsoft voice first. */
  cloud: boolean;
  gender: VoiceGender;
  rate: SpeechRate;
}

export interface SpeakArgs {
  /** Identifies what is being read (e.g. "home-result") so the UI can show play/stop on the right button. */
  key: string;
  text: string;
  lang: string;
  config: TtsConfig;
  onFallback?: (reason: FallbackReason) => void;
}

type ChunkAudio = { ok: true; uri: string } | { ok: false; code: ApiErrorCode };

const MAX_CACHE_FILES = 80;
let cacheDir: Directory | null = null;
let cacheChecked = false;

function audioCache(): Directory | null {
  if (cacheChecked) return cacheDir;
  cacheChecked = true;
  try {
    const dir = new Directory(Paths.cache, 'tts');
    if (!dir.exists) dir.create({ intermediates: true });
    else if (dir.list().length > MAX_CACHE_FILES) {
      dir.delete();
      dir.create({ intermediates: true });
    }
    cacheDir = dir;
  } catch {
    cacheDir = null;
  }
  return cacheDir;
}

const deviceVoiceCache = new Map<string, boolean>();
async function hasDeviceVoice(lang: string): Promise<boolean> {
  const cached = deviceVoiceCache.get(lang);
  if (cached !== undefined) return cached;
  try {
    const voices = await Speech.getAvailableVoicesAsync();
    // Some Android engines report no voice list at all; then just try.
    const ok = voices.length === 0 || voices.some((v) => v.language.toLowerCase().replace('_', '-').startsWith(lang));
    deviceVoiceCache.set(lang, ok);
    return ok;
  } catch {
    return true;
  }
}

class TtsController {
  private snap: TtsSnapshot = { status: 'idle', key: null, engine: null };
  private listeners = new Set<(s: TtsSnapshot) => void>();
  private session = 0;
  private player: AudioPlayer | null = null;
  private abort: AbortController | null = null;
  private finish: (() => void) | null = null;

  get snapshot(): TtsSnapshot {
    return this.snap;
  }

  subscribe(fn: (s: TtsSnapshot) => void): () => void {
    this.listeners.add(fn);
    fn(this.snap);
    return () => {
      this.listeners.delete(fn);
    };
  }

  private set(patch: Partial<TtsSnapshot>) {
    this.snap = { ...this.snap, ...patch };
    for (const l of this.listeners) l(this.snap);
  }

  isActive(key: string): boolean {
    return this.snap.key === key && this.snap.status !== 'idle';
  }

  /** Stops whatever is being read. Safe to call at any time. */
  stop = (): void => {
    this.session++;
    this.abort?.abort();
    this.abort = null;
    const f = this.finish;
    this.finish = null;
    f?.();
    void Speech.stop().catch(() => undefined);
    if (this.snap.status !== 'idle') this.set({ status: 'idle', key: null, engine: null });
  };

  async speak(args: SpeakArgs): Promise<void> {
    this.stop();
    const id = ++this.session;
    const chunks = chunkText(args.text, TTS_CHUNK_CHARS).map((c) => c.text);
    if (!chunks.length) return;
    this.set({ status: 'loading', key: args.key, engine: args.config.cloud ? 'cloud' : 'device' });

    let i = 0;
    if (args.config.cloud && args.config.baseUrl) {
      const ctrl = new AbortController();
      this.abort = ctrl;
      let next: Promise<ChunkAudio> | null = this.fetchChunk(chunks[0] ?? '', args, ctrl.signal);
      for (; i < chunks.length; i++) {
        const res: ChunkAudio = next ? await next : { ok: false, code: 'UPSTREAM_ERROR' };
        if (id !== this.session) return;
        if (!res.ok) {
          if (res.code === 'CANCELLED') return;
          args.onFallback?.(res.code);
          break;
        }
        next = i + 1 < chunks.length ? this.fetchChunk(chunks[i + 1] ?? '', args, ctrl.signal) : null;
        this.set({ status: 'playing', engine: 'cloud' });
        const played = await this.playFile(res.uri, id);
        if (id !== this.session) return;
        if (!played) {
          args.onFallback?.('PLAYBACK');
          break;
        }
      }
      if (this.abort === ctrl) this.abort = null;
      if (i >= chunks.length) {
        this.done(id);
        return;
      }
    }
    if (!(await hasDeviceVoice(args.lang))) args.onFallback?.('NO_DEVICE_VOICE');
    if (id !== this.session) return;
    await this.speakDevice(chunks.slice(i), args, id);
    this.done(id);
  }

  private async fetchChunk(text: string, args: SpeakArgs, signal: AbortSignal): Promise<ChunkAudio> {
    const { gender, rate, baseUrl, appKey } = args.config;
    const dir = audioCache();
    const name = `${hash32(`${args.lang}|${gender}|${rate}|${text}`)}-${text.length}.mp3`;
    let file: File | null = null;
    try {
      if (dir) {
        file = new File(dir, name);
        if (file.exists && (file.size ?? 0) > 0) return { ok: true, uri: file.uri };
      }
    } catch {
      file = null;
    }
    const res = await speakText({ baseUrl, appKey, text, lang: args.lang, gender, rate: RATE_PERCENT[rate], signal });
    if (!res.ok) return { ok: false, code: res.code };
    try {
      const target = file ?? new File(Paths.cache, `tts-${name}`);
      if (target.exists) target.delete();
      target.create();
      await target.write(res.bytes);
      return { ok: true, uri: target.uri };
    } catch {
      return { ok: false, code: 'MALFORMED_RESPONSE' };
    }
  }

  private async playFile(uri: string, id: number): Promise<boolean> {
    // Route to the loudspeaker even right after the microphone was used (conversation mode).
    await setAudioModeAsync({ playsInSilentMode: true, allowsRecording: false, interruptionMode: 'duckOthers' }).catch(() => undefined);
    if (id !== this.session) return true;
    return new Promise<boolean>((resolve) => {
      let player: AudioPlayer;
      try {
        player = createAudioPlayer({ uri });
      } catch {
        resolve(false);
        return;
      }
      this.player = player;
      let started = false;
      let settled = false;
      let endTimer: ReturnType<typeof setTimeout> | null = null;
      const settle = (ok: boolean) => {
        if (settled) return;
        settled = true;
        clearTimeout(startTimer);
        if (endTimer) clearTimeout(endTimer);
        sub.remove();
        try {
          player.pause();
        } catch {
          /* already released */
        }
        try {
          player.remove();
        } catch {
          /* already released */
        }
        if (this.player === player) this.player = null;
        if (this.finish === finishThis) this.finish = null;
        resolve(ok);
      };
      const finishThis = () => settle(true);
      const sub = player.addListener('playbackStatusUpdate', (st) => {
        if (st.playing) started = true;
        if (!endTimer && st.isLoaded && st.duration > 0) {
          // Safety net in case "didJustFinish" never arrives on some devices.
          endTimer = setTimeout(() => settle(true), (st.duration / Math.max(0.5, st.playbackRate || 1)) * 1000 + 4000);
        }
        if (st.didJustFinish) settle(true);
      });
      const startTimer = setTimeout(() => {
        if (!started) settle(false);
      }, 10000);
      this.finish = finishThis;
      try {
        player.play();
      } catch {
        settle(false);
      }
    });
  }

  private async speakDevice(chunks: string[], args: SpeakArgs, id: number): Promise<void> {
    this.set({ status: 'playing', engine: 'device' });
    const language = speechLocale(args.lang);
    for (const c of chunks) {
      if (id !== this.session) return;
      await new Promise<void>((resolve) => {
        this.finish = resolve;
        Speech.speak(c, {
          language,
          rate: RATE_DEVICE[args.config.rate],
          onDone: () => resolve(),
          onStopped: () => resolve(),
          onError: () => resolve(),
        });
      });
    }
  }

  private done(id: number) {
    if (id !== this.session) return;
    this.finish = null;
    this.set({ status: 'idle', key: null, engine: null });
  }
}

export const tts = new TtsController();

/** Removes cached read-aloud audio from the phone ("Tüm verilerimi sil"). */
export function clearAudioCache(): void {
  tts.stop();
  try {
    const dir = new Directory(Paths.cache, 'tts');
    if (dir.exists) dir.delete();
  } catch {
    /* nothing cached */
  }
  cacheChecked = false;
  cacheDir = null;
}

export const FALLBACK_MESSAGES: Record<string, string> = {
  NOT_CONFIGURED: 'Microsoft sesi sunucuda açık değil; telefonun sesi kullanılıyor.',
  QUOTA_EXCEEDED: 'Aylık ücretsiz Microsoft ses kotası doldu; telefonun sesi kullanılıyor.',
  NETWORK_ERROR: 'İnternet yok; telefonun sesi kullanılıyor.',
  TIMEOUT: 'Microsoft sesi gecikti; telefonun sesi kullanılıyor.',
  PLAYBACK: 'Ses dosyası çalınamadı; telefonun sesi kullanılıyor.',
  NO_DEVICE_VOICE: 'Telefonunuzda bu dil için ses paketi yok. Telefon ayarları › Metin okuma bölümünden indirebilirsiniz.',
  DEFAULT: 'Microsoft sesine ulaşılamadı; telefonun sesi kullanılıyor.',
};
