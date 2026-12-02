/**
 * POST /v1/speak — read text aloud with Microsoft neural voices.
 *
 *   body: { text, lang, gender?: "female" | "male", rate?: -50…50 (percent) }
 *   200 : audio/mpeg (MP3)
 *
 * Providers, tried in order:
 *   1. edge  — the Qelixa server on Render (QELIXA_SERVER_URL): Microsoft Edge's free voices through
 *              the open-source edge-tts library. No Microsoft key needed.
 *   2. azure — Azure AI Speech (AZURE_SPEECH_KEY + AZURE_SPEECH_REGION), official free F0 tier.
 * When none works the app falls back to the phone's own voice.
 */
import { ApiError, baseHeaders, isTimeout, upstream, validRegion, type Cors, type QelixaEnv } from './http';

export const SPEAK_MAX_CHARS = 3000;
const OUTPUT_FORMAT = 'audio-24khz-48kbitrate-mono-mp3';

/** One female and one male neural voice per app language. Change names here to switch voices. */
export const VOICES: Record<string, { locale: string; female: string; male: string }> = {
  tr: { locale: 'tr-TR', female: 'tr-TR-EmelNeural', male: 'tr-TR-AhmetNeural' },
  en: { locale: 'en-US', female: 'en-US-JennyNeural', male: 'en-US-GuyNeural' },
  de: { locale: 'de-DE', female: 'de-DE-KatjaNeural', male: 'de-DE-ConradNeural' },
  fr: { locale: 'fr-FR', female: 'fr-FR-DeniseNeural', male: 'fr-FR-HenriNeural' },
  es: { locale: 'es-ES', female: 'es-ES-ElviraNeural', male: 'es-ES-AlvaroNeural' },
  it: { locale: 'it-IT', female: 'it-IT-ElsaNeural', male: 'it-IT-DiegoNeural' },
  pt: { locale: 'pt-BR', female: 'pt-BR-FranciscaNeural', male: 'pt-BR-AntonioNeural' },
  nl: { locale: 'nl-NL', female: 'nl-NL-ColetteNeural', male: 'nl-NL-MaartenNeural' },
  ru: { locale: 'ru-RU', female: 'ru-RU-SvetlanaNeural', male: 'ru-RU-DmitryNeural' },
  uk: { locale: 'uk-UA', female: 'uk-UA-PolinaNeural', male: 'uk-UA-OstapNeural' },
  pl: { locale: 'pl-PL', female: 'pl-PL-ZofiaNeural', male: 'pl-PL-MarekNeural' },
  el: { locale: 'el-GR', female: 'el-GR-AthinaNeural', male: 'el-GR-NestorasNeural' },
  sv: { locale: 'sv-SE', female: 'sv-SE-SofieNeural', male: 'sv-SE-MattiasNeural' },
  az: { locale: 'az-AZ', female: 'az-AZ-BanuNeural', male: 'az-AZ-BabekNeural' },
  ar: { locale: 'ar-SA', female: 'ar-SA-ZariyahNeural', male: 'ar-SA-HamedNeural' },
  fa: { locale: 'fa-IR', female: 'fa-IR-DilaraNeural', male: 'fa-IR-FaridNeural' },
  hi: { locale: 'hi-IN', female: 'hi-IN-SwaraNeural', male: 'hi-IN-MadhurNeural' },
  ja: { locale: 'ja-JP', female: 'ja-JP-NanamiNeural', male: 'ja-JP-KeitaNeural' },
  ko: { locale: 'ko-KR', female: 'ko-KR-SunHiNeural', male: 'ko-KR-InJoonNeural' },
  zh: { locale: 'zh-CN', female: 'zh-CN-XiaoxiaoNeural', male: 'zh-CN-YunxiNeural' },
};

export function speechConfigured(env: QelixaEnv): boolean {
  return !!env.AZURE_SPEECH_KEY?.trim() && !!validRegion(env.AZURE_SPEECH_REGION);
}

/** Normalised https address of the Qelixa server (Render), or null. */
export function serverUrl(env: QelixaEnv): string | null {
  const raw = (env.QELIXA_SERVER_URL ?? '').trim().replace(/\/+$/, '');
  if (!raw) return null;
  try {
    const u = new URL(raw);
    if (u.protocol !== 'https:' && !(u.protocol === 'http:' && (u.hostname === '127.0.0.1' || u.hostname === 'localhost'))) return null;
    return u.toString().replace(/\/+$/, '');
  } catch {
    return null;
  }
}

export type SpeechProvider = 'edge' | 'azure';

export function speechProviders(env: QelixaEnv): SpeechProvider[] {
  const out: SpeechProvider[] = [];
  if (serverUrl(env)) out.push('edge');
  if (speechConfigured(env)) out.push('azure');
  return out;
}

/** Headers for calls to the Qelixa server. */
export function serverHeaders(env: QelixaEnv): Record<string, string> {
  const key = env.QELIXA_SERVER_KEY?.trim();
  return { 'Content-Type': 'application/json', ...(key ? { 'X-Server-Key': key } : {}) };
}

/** Pings the Qelixa server so a sleeping free instance starts booting. Resolves to "is it up". */
export async function warmVoiceService(env: QelixaEnv, timeoutMs: number): Promise<boolean> {
  const base = serverUrl(env);
  if (!base) return false;
  try {
    const res = await upstream.fetch(`${base}/health`, { method: 'GET', signal: AbortSignal.timeout(timeoutMs) });
    return res.ok;
  } catch {
    return false;
  }
}

export function escapeXml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[c] ?? c);
}

/** Builds SSML; blank lines become a pause, single line breaks a short pause (lists, titles). */
export function buildSsml(text: string, voice: string, locale: string, rate: number): string {
  const clean = text
    .replace(/\r\n?/g, '\n')
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim();
  const paragraphs = clean
    .split(/\n{2,}/)
    .map((p) =>
      p
        .split('\n')
        .map((l) => escapeXml(l.trim()))
        .filter(Boolean)
        .join('<break time="250ms"/>'),
    )
    .filter(Boolean);
  const body = paragraphs.join('<break time="450ms"/>');
  const pct = `${rate >= 0 ? '+' : ''}${rate}%`;
  return (
    `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="${locale}">` +
    `<voice name="${voice}"><prosody rate="${pct}">${body}</prosody></voice></speak>`
  );
}

function speechError(status: number): ApiError {
  if (status === 401) return new ApiError(502, 'UPSTREAM_AUTH');
  if (status === 403) return new ApiError(429, 'QUOTA_EXCEEDED', 'Aylık ücretsiz sesli okuma kotası doldu.');
  if (status === 429) return new ApiError(429, 'RATE_LIMITED');
  if (status === 408) return new ApiError(504, 'TIMEOUT');
  if (status === 400) return new ApiError(502, 'UPSTREAM_ERROR', 'Ses servisi isteği kabul etmedi.');
  return new ApiError(502, 'UPSTREAM_ERROR', 'Ses servisi şu an yanıt vermiyor.');
}

async function speakWithEdge(env: QelixaEnv, text: string, voice: string, rate: number): Promise<ArrayBuffer> {
  const base = serverUrl(env) as string;
  let res: Response;
  try {
    res = await upstream.fetch(`${base}/speak`, {
      method: 'POST',
      headers: serverHeaders(env),
      body: JSON.stringify({ text, voice, rate }),
      signal: AbortSignal.timeout(25000),
    });
  } catch (err) {
    // A sleeping free instance can take longer than this to wake up.
    throw isTimeout(err) ? new ApiError(504, 'TIMEOUT', 'Ses servisi uyanıyor; biraz sonra tekrar deneyin.') : new ApiError(502, 'UPSTREAM_ERROR', 'Ses servisine ulaşılamadı.');
  }
  if (!res.ok) {
    if (res.status === 401) throw new ApiError(502, 'UPSTREAM_AUTH', 'Sunucu anahtarı uyuşmuyor (QELIXA_SERVER_KEY ≠ SERVER_KEY).');
    if (res.status === 429) throw new ApiError(429, 'RATE_LIMITED');
    if (res.status === 504) throw new ApiError(504, 'TIMEOUT');
    throw new ApiError(502, 'UPSTREAM_ERROR', 'Microsoft Edge sesi şu an üretilemedi.');
  }
  return res.arrayBuffer();
}

async function speakWithAzure(env: QelixaEnv, text: string, voice: string, locale: string, rate: number): Promise<ArrayBuffer> {
  const region = validRegion(env.AZURE_SPEECH_REGION) as string;
  let res: Response;
  try {
    res = await upstream.fetch(`https://${region}.tts.speech.microsoft.com/cognitiveservices/v1`, {
      method: 'POST',
      headers: {
        'Ocp-Apim-Subscription-Key': (env.AZURE_SPEECH_KEY ?? '').trim(),
        'Content-Type': 'application/ssml+xml',
        'X-Microsoft-OutputFormat': OUTPUT_FORMAT,
        'User-Agent': 'qelixa-api',
      },
      body: buildSsml(text, voice, locale, rate),
      signal: AbortSignal.timeout(25000),
    });
  } catch (err) {
    throw isTimeout(err) ? new ApiError(504, 'TIMEOUT') : new ApiError(502, 'UPSTREAM_ERROR', 'Ses servisine ulaşılamadı.');
  }
  if (!res.ok) throw speechError(res.status);
  return res.arrayBuffer();
}

export async function handleSpeak(body: Record<string, unknown>, env: QelixaEnv, cors: Cors): Promise<Response> {
  const providers = speechProviders(env);
  if (!providers.length) throw new ApiError(501, 'NOT_CONFIGURED', 'Microsoft sesli okuma sunucuda yapılandırılmadı.');
  const text = typeof body.text === 'string' ? body.text.trim() : '';
  const lang = typeof body.lang === 'string' ? body.lang.trim().toLowerCase() : '';
  const gender = body.gender === 'male' ? 'male' : 'female';
  const rawRate = typeof body.rate === 'number' && Number.isFinite(body.rate) ? Math.round(body.rate) : 0;
  const rate = Math.max(-50, Math.min(50, rawRate));

  if (!text) throw new ApiError(400, 'EMPTY_TEXT', 'Okunacak metin boş olamaz.');
  if (text.length > SPEAK_MAX_CHARS) throw new ApiError(413, 'TEXT_TOO_LONG', `Tek seferde en fazla ${SPEAK_MAX_CHARS} karakter okunabilir.`);
  const v = VOICES[lang];
  if (!v) throw new ApiError(422, 'UNSUPPORTED_LANGUAGE');
  const voice = v[gender];

  let lastError: ApiError | null = null;
  for (const provider of providers) {
    try {
      const audio = provider === 'edge' ? await speakWithEdge(env, text, voice, rate) : await speakWithAzure(env, text, voice, v.locale, rate);
      // Services may answer 200 with no audio when the voice cannot read the text.
      if (audio.byteLength < 64) throw new ApiError(502, 'MALFORMED_RESPONSE', 'Ses servisi boş ses döndürdü.');
      return new Response(audio, {
        status: 200,
        headers: {
          ...baseHeaders(cors, 'audio/mpeg'),
          'Content-Length': String(audio.byteLength),
          'X-Qelixa-Voice': voice,
          'X-Qelixa-Voice-Provider': provider,
        },
      });
    } catch (err) {
      lastError = err instanceof ApiError ? err : new ApiError(502, 'UPSTREAM_ERROR');
    }
  }
  throw lastError ?? new ApiError(502, 'UPSTREAM_ERROR');
}
