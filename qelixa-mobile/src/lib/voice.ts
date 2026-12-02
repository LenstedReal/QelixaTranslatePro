/** Pure helpers for speech recognition and read-aloud (no native imports, unit-tested). */
import { AUTO, isSupported } from './languages';

export type SpeechRate = 'slow' | 'normal' | 'fast';
export type VoiceGender = 'female' | 'male';
export type TtsEngine = 'cloud' | 'device';

/** Percent passed to the Microsoft voice (SSML prosody rate). */
export const RATE_PERCENT: Record<SpeechRate, number> = { slow: -25, normal: 0, fast: 20 };
/** Multiplier for the phone's own voice (expo-speech, 1 = normal). */
export const RATE_DEVICE: Record<SpeechRate, number> = { slow: 0.8, normal: 1, fast: 1.2 };

/** Max characters per read-aloud request (the server accepts up to 3000). Smaller = faster start. */
export const TTS_CHUNK_CHARS = 900;

/**
 * Turkish message for an expo-speech-recognition error code.
 * Returns null for codes that need no message (user cancelled).
 */
export function sttErrorMessage(code: string): string | null {
  switch (code) {
    case 'aborted':
      return null;
    case 'not-allowed':
      return 'Mikrofon izni verilmedi. Sesle yazmak için izin vermeniz gerekiyor.';
    case 'service-not-allowed':
      return 'Konuşma tanıma servisi kapalı. Telefonun ses/Google ayarlarını kontrol edin.';
    case 'language-not-supported':
      return 'Bu dil için konuşma tanıma cihazınızda desteklenmiyor.';
    case 'network':
      return 'Konuşma tanıma için internet bağlantısı gerekli.';
    case 'no-speech':
    case 'speech-timeout':
    case 'nomatch':
      return 'Ses algılanamadı. Mikrofona yakın ve net konuşarak tekrar deneyin.';
    case 'audio-capture':
      return 'Mikrofona erişilemedi. Başka bir uygulama mikrofonu kullanıyor olabilir.';
    case 'busy':
      return 'Konuşma tanıma meşgul. Birkaç saniye sonra tekrar deneyin.';
    case 'interrupted':
      return 'Dinleme kesildi (arama veya başka bir ses nedeniyle).';
    case 'too-many-requests':
      return 'Çok sık deneme yapıldı. Biraz bekleyip tekrar deneyin.';
    default:
      return 'Konuşma tanıma başarısız oldu. Tekrar deneyin.';
  }
}

/** Which language to listen in when the source is "auto" (a recognizer needs one language). */
export function pickDictationLang(o: { source: string; target: string; lastDetected?: string; defaultSource?: string }): string {
  if (o.source !== AUTO && isSupported(o.source)) return o.source;
  const candidates = [o.lastDetected, o.defaultSource, o.target === 'tr' ? 'en' : 'tr', 'en'];
  for (const c of candidates) if (c && c !== AUTO && isSupported(c) && c !== o.target) return c;
  return 'en';
}

/** Appends recognized speech to what is already typed, with a natural separator. */
export function appendTranscript(existing: string, transcript: string): string {
  const t = transcript.trim();
  if (!t) return existing;
  const e = existing.replace(/[ \t]+$/, '');
  if (!e) return t;
  return e.endsWith('\n') ? `${e}${t}` : `${e} ${t}`;
}
