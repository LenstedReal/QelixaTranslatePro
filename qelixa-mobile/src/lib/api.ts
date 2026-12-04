import { MODEL_ID } from './languages';

/**
 * Client for the Qelixa Worker API. Pure TypeScript (only `fetch`), so it is unit-tested in Node.
 *
 *   POST /v1/translate  → translateText()
 *   POST /v1/speak      → speakText()     (Microsoft neural voice, MP3 bytes)
 *   POST /v1/extract    → extractUrl()    (readable text of a web page)
 *   GET  /v1/health     → checkHealth()   (which engines / features the server has)
 */

export type ApiErrorCode =
  | 'CONFIG_MISSING'
  | 'EMPTY_TEXT'
  | 'TEXT_TOO_LONG'
  | 'UNSUPPORTED_LANGUAGE'
  | 'UNAUTHORIZED'
  | 'NOT_FOUND'
  | 'RATE_LIMITED'
  | 'QUOTA_EXCEEDED'
  | 'UPSTREAM_ERROR'
  | 'TIMEOUT'
  | 'NETWORK_ERROR'
  | 'MALFORMED_RESPONSE'
  | 'CANCELLED'
  | 'NOT_CONFIGURED'
  | 'UPSTREAM_AUTH'
  | 'INVALID_URL'
  | 'URL_BLOCKED'
  | 'FETCH_FAILED'
  | 'UNSUPPORTED_CONTENT'
  | 'NO_TEXT_FOUND';

export interface ApiErr {
  ok: false;
  code: ApiErrorCode;
  message: string;
  retryable: boolean;
  status?: number;
}

export interface TranslateOk {
  ok: true;
  text: string;
  model: string;
  engine: string;
  /** Resolved source language (the detected one when "auto" was sent). */
  sourceLang: string;
  /** Set only when the server detected the language itself. */
  detectedLang?: string;
  targetLang: string;
}

/** @deprecated kept for older imports */
export type TranslateErr = ApiErr;
export type TranslateResult = TranslateOk | ApiErr;

export const ERROR_MESSAGES: Record<ApiErrorCode, string> = {
  CONFIG_MISSING: 'Çeviri hizmeti şu anda kullanılamıyor. Lütfen daha sonra tekrar deneyin.',
  EMPTY_TEXT: 'Çevirmek için bir metin yazın.',
  TEXT_TOO_LONG: 'Metin çok uzun. Uzun metinler için Belge Çevirisi aracını kullanın.',
  UNSUPPORTED_LANGUAGE: 'Bu dil çifti desteklenmiyor.',
  UNAUTHORIZED: 'Çeviri hizmeti bu sürümü kabul etmedi. Lütfen uygulamayı güncelleyin.',
  NOT_FOUND: 'Çeviri hizmetine ulaşılamadı. Lütfen uygulamayı güncelleyip tekrar deneyin.',
  RATE_LIMITED: 'Çok sık deneme yapıldı. Birkaç saniye bekleyip tekrar deneyin.',
  QUOTA_EXCEEDED: 'Bugünlük çeviri sınırına ulaşıldı. Lütfen daha sonra tekrar deneyin.',
  UPSTREAM_ERROR: 'Çeviri hizmeti şu anda yanıt vermiyor. Biraz sonra tekrar deneyin.',
  TIMEOUT: 'Çeviri beklenenden uzun sürdü. Lütfen tekrar deneyin.',
  NETWORK_ERROR: 'Bağlantı kurulamadı. İnternetinizi kontrol edip tekrar deneyin.',
  MALFORMED_RESPONSE: 'Çeviri alınamadı. Lütfen tekrar deneyin.',
  CANCELLED: 'İşlem iptal edildi.',
  NOT_CONFIGURED: 'Bu özellik şu anda kullanılamıyor.',
  UPSTREAM_AUTH: 'Bu özellik şu anda kullanılamıyor.',
  INVALID_URL: 'Geçerli bir web adresi girin (ör. https://ornek.com/haber).',
  URL_BLOCKED: 'Bu adres güvenlik nedeniyle açılamaz.',
  FETCH_FAILED: 'Sayfa indirilemedi. Adresi kontrol edin.',
  UNSUPPORTED_CONTENT: 'Bu adres bir web sayfası değil (PDF, görsel vb.). Bir web sayfası adresi deneyin.',
  NO_TEXT_FOUND: 'Sayfada çevrilecek metin bulunamadı.',
};

const RETRYABLE: ReadonlySet<ApiErrorCode> = new Set(['RATE_LIMITED', 'UPSTREAM_ERROR', 'TIMEOUT', 'NETWORK_ERROR']);

export function fail(code: ApiErrorCode, status?: number): ApiErr {
  return { ok: false, code, message: ERROR_MESSAGES[code], retryable: RETRYABLE.has(code), status };
}

/** Pulls the translated text out of every response shape the Worker (or raw Workers AI) may return. */
export function extractTranslatedText(body: unknown): string | null {
  if (!body || typeof body !== 'object') return null;
  const o = body as Record<string, unknown>;
  const candidates: unknown[] = [];
  if (o.data && typeof o.data === 'object') {
    const d = o.data as Record<string, unknown>;
    candidates.push(d.translated_text, d.translatedText);
  }
  candidates.push(o.translated_text, o.translatedText);
  if (o.result && typeof o.result === 'object') {
    candidates.push((o.result as Record<string, unknown>).translated_text);
  }
  for (const c of candidates) if (typeof c === 'string' && c.trim().length > 0) return c;
  return null;
}

function codeFromBody(body: unknown): ApiErrorCode | null {
  if (!body || typeof body !== 'object') return null;
  const err = (body as { error?: { code?: unknown } }).error;
  const code = typeof err?.code === 'string' ? err.code : null;
  if (code && code in ERROR_MESSAGES) return code as ApiErrorCode;
  return null;
}

export function mapHttpError(status: number, body: unknown): ApiErrorCode {
  const fromBody = codeFromBody(body);
  if (fromBody && fromBody !== 'CANCELLED' && fromBody !== 'CONFIG_MISSING' && fromBody !== 'NETWORK_ERROR') return fromBody;
  if (status === 401 || status === 403) return 'UNAUTHORIZED';
  if (status === 404 || status === 405) return 'NOT_FOUND';
  if (status === 413) return 'TEXT_TOO_LONG';
  if (status === 415) return 'UNSUPPORTED_CONTENT';
  if (status === 400 || status === 422) return 'UNSUPPORTED_LANGUAGE';
  if (status === 429) return 'RATE_LIMITED';
  if (status === 501) return 'NOT_CONFIGURED';
  if (status === 504) return 'TIMEOUT';
  return 'UPSTREAM_ERROR';
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const t = setTimeout(resolve, ms);
    signal?.addEventListener('abort', () => {
      clearTimeout(t);
      resolve();
    });
  });
}

interface CallOptions {
  baseUrl: string | null;
  path: string;
  method?: 'GET' | 'POST';
  body?: unknown;
  appKey?: string;
  signal?: AbortSignal;
  timeoutMs: number;
  retries: number;
  fetchImpl?: typeof fetch;
  /** Read the success body as bytes instead of JSON. */
  binary?: boolean;
}

type CallOk = { ok: true; status: number; json: unknown; bytes: Uint8Array | null; headers: Headers };

/** One HTTP call with timeout, cancellation, retry with backoff and uniform error codes. */
async function call(o: CallOptions): Promise<CallOk | ApiErr> {
  if (!o.baseUrl) return fail('CONFIG_MISSING');
  const doFetch = o.fetchImpl ?? fetch;
  const url = `${o.baseUrl}${o.path}`;

  for (let attempt = 0; attempt <= o.retries; attempt++) {
    if (o.signal?.aborted) return fail('CANCELLED');
    const ctrl = new AbortController();
    let timedOut = false;
    const onAbort = () => ctrl.abort();
    o.signal?.addEventListener('abort', onAbort);
    const timer = setTimeout(() => {
      timedOut = true;
      ctrl.abort();
    }, o.timeoutMs);

    let result: CallOk | ApiErr;
    try {
      const res = await doFetch(url, {
        method: o.method ?? 'POST',
        headers: {
          ...(o.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
          Accept: o.binary ? 'audio/mpeg, application/json' : 'application/json',
          ...(o.appKey ? { 'X-Qelixa-Key': o.appKey } : {}),
        },
        body: o.body !== undefined ? JSON.stringify(o.body) : undefined,
        signal: ctrl.signal,
      });
      const isJson = (res.headers.get('content-type') ?? '').includes('json');
      if (res.ok && o.binary && !isJson) {
        const buf = new Uint8Array(await res.arrayBuffer());
        result = buf.byteLength > 0 ? { ok: true, status: res.status, json: null, bytes: buf, headers: res.headers } : fail('MALFORMED_RESPONSE', res.status);
      } else {
        let body: unknown = null;
        try {
          body = await res.json();
        } catch {
          body = null;
        }
        if (res.ok && !o.binary) result = { ok: true, status: res.status, json: body, bytes: null, headers: res.headers };
        else if (res.ok) result = fail('MALFORMED_RESPONSE', res.status);
        else result = fail(mapHttpError(res.status, body), res.status);
      }
    } catch {
      if (o.signal?.aborted) result = fail('CANCELLED');
      else result = fail(timedOut ? 'TIMEOUT' : 'NETWORK_ERROR');
    } finally {
      clearTimeout(timer);
      o.signal?.removeEventListener('abort', onAbort);
    }

    if (!result.ok && result.retryable && attempt < o.retries && !o.signal?.aborted) {
      await sleep(600 * 2 ** attempt + Math.floor(Math.random() * 250), o.signal);
      continue;
    }
    return result;
  }
  return fail('UPSTREAM_ERROR');
}

// ───────────────────────────── translate ─────────────────────────────

export interface TranslateOptions {
  baseUrl: string | null;
  text: string;
  /** ISO code, or "auto" to let the server detect it (only when the server supports it). */
  sourceLang: string;
  targetLang: string;
  /** On-device guess sent along with "auto"; the server uses it if its own detection is unavailable. */
  sourceHint?: string;
  signal?: AbortSignal;
  timeoutMs?: number;
  retries?: number;
  appKey?: string;
  fetchImpl?: typeof fetch;
}

export async function translateText(opts: TranslateOptions): Promise<TranslateResult> {
  const res = await call({
    baseUrl: opts.baseUrl,
    path: '/v1/translate',
    body: {
      text: opts.text,
      source_lang: opts.sourceLang,
      target_lang: opts.targetLang,
      ...(opts.sourceHint ? { source_hint: opts.sourceHint } : {}),
    },
    appKey: opts.appKey,
    signal: opts.signal,
    timeoutMs: opts.timeoutMs ?? 25000,
    retries: opts.retries ?? 1,
    fetchImpl: opts.fetchImpl,
  });
  if (!res.ok) return res;
  const text = extractTranslatedText(res.json);
  if (!text) return fail('MALFORMED_RESPONSE', res.status);
  const data = ((res.json as { data?: Record<string, unknown> } | null)?.data ?? {}) as Record<string, unknown>;
  const str = (v: unknown) => (typeof v === 'string' && v ? v : undefined);
  const detected = str(data.detected_language);
  const source = str(data.source_language) ?? (opts.sourceLang === 'auto' ? (detected ?? opts.sourceHint ?? 'auto') : opts.sourceLang);
  return {
    ok: true,
    text,
    model: str(data.model) ?? MODEL_ID,
    engine: str(data.engine) ?? 'm2m100',
    sourceLang: source,
    ...(detected ? { detectedLang: detected } : {}),
    targetLang: opts.targetLang,
  };
}

// ───────────────────────────── speak (Microsoft neural voice) ─────────────────────────────

export interface SpeakOptions {
  baseUrl: string | null;
  text: string;
  lang: string;
  gender?: 'female' | 'male';
  /** Percent, -50…50. */
  rate?: number;
  signal?: AbortSignal;
  timeoutMs?: number;
  appKey?: string;
  fetchImpl?: typeof fetch;
}

export type SpeakResult = { ok: true; bytes: Uint8Array; voice: string | null } | ApiErr;

export async function speakText(o: SpeakOptions): Promise<SpeakResult> {
  const res = await call({
    baseUrl: o.baseUrl,
    path: '/v1/speak',
    body: { text: o.text, lang: o.lang, gender: o.gender ?? 'female', rate: o.rate ?? 0 },
    appKey: o.appKey,
    signal: o.signal,
    timeoutMs: o.timeoutMs ?? 20000,
    retries: 0,
    fetchImpl: o.fetchImpl,
    binary: true,
  });
  if (!res.ok) return res;
  if (!res.bytes) return fail('MALFORMED_RESPONSE', res.status);
  return { ok: true, bytes: res.bytes, voice: res.headers.get('x-qelixa-voice') };
}

// ───────────────────────────── extract (web page text) ─────────────────────────────

export interface WebPage {
  url: string;
  title: string;
  text: string;
  truncated: boolean;
  lang: string;
}

export async function extractUrl(o: {
  baseUrl: string | null;
  url: string;
  signal?: AbortSignal;
  appKey?: string;
  fetchImpl?: typeof fetch;
}): Promise<{ ok: true; page: WebPage } | ApiErr> {
  const res = await call({
    baseUrl: o.baseUrl,
    path: '/v1/extract',
    body: { url: o.url },
    appKey: o.appKey,
    signal: o.signal,
    timeoutMs: 20000,
    retries: 1,
    fetchImpl: o.fetchImpl,
  });
  if (!res.ok) return res;
  const d = (res.json as { data?: Record<string, unknown> } | null)?.data;
  if (!d || typeof d.text !== 'string' || !d.text.trim()) return fail('NO_TEXT_FOUND', res.status);
  return {
    ok: true,
    page: {
      url: typeof d.url === 'string' ? d.url : o.url,
      title: typeof d.title === 'string' ? d.title : '',
      text: d.text,
      truncated: d.truncated === true,
      lang: typeof d.lang === 'string' ? d.lang : '',
    },
  };
}

// ───────────────────────────── report (Google Play AI-content requirement) ─────────────────────────────

export type ReportReason = 'wrong' | 'offensive' | 'other';

export async function reportTranslation(o: {
  baseUrl: string | null;
  appKey?: string;
  reason: ReportReason;
  source: string;
  translated: string;
  sourceLang: string;
  targetLang: string;
  note?: string;
  app?: string;
  fetchImpl?: typeof fetch;
}): Promise<{ ok: true } | ApiErr> {
  const res = await call({
    baseUrl: o.baseUrl,
    path: '/v1/report',
    body: {
      reason: o.reason,
      source: o.source.slice(0, 4000),
      translated: o.translated.slice(0, 6000),
      sourceLang: o.sourceLang,
      targetLang: o.targetLang,
      note: (o.note ?? '').slice(0, 500),
      app: o.app ?? '',
    },
    appKey: o.appKey,
    timeoutMs: 25000,
    retries: 1,
    fetchImpl: o.fetchImpl,
  });
  return res.ok ? { ok: true } : res;
}

// ───────────────────────────── health ─────────────────────────────

export interface ServerFeatures {
  translate: boolean;
  autoDetect: boolean;
  speak: boolean;
  extract: boolean;
  report: boolean;
}

export interface HealthResult {
  ok: boolean;
  model?: string;
  message: string;
  latencyMs?: number;
  version?: string;
  engine?: string;
  engines?: { m2m100: boolean; azure: boolean };
  features?: ServerFeatures;
  maxChars?: number;
  /** Read-aloud providers on the server ("edge", "azure"). */
  voice?: string[];
  /** Only with warm: true — whether the voice service answered (it may still be waking up). */
  voiceReady?: boolean;
}

/**
 * Asks the server what it offers. With warm: true the server also wakes its voice service
 * (a free instance sleeps when idle) and waits up to ~12 s for it — used by the splash screen.
 */
export async function checkHealth(
  baseUrl: string | null,
  fetchImpl: typeof fetch = fetch,
  opts: { warm?: boolean; timeoutMs?: number } = {},
): Promise<HealthResult> {
  if (!baseUrl) return { ok: false, message: ERROR_MESSAGES.CONFIG_MISSING };
  const started = Date.now();
  const res = await call({
    baseUrl,
    path: opts.warm ? '/v1/health?warm=1' : '/v1/health',
    method: 'GET',
    timeoutMs: opts.timeoutMs ?? (opts.warm ? 13000 : 10000),
    retries: 0,
    fetchImpl,
  });
  const latencyMs = Date.now() - started;
  if (!res.ok) {
    if (res.code === 'NOT_FOUND') return { ok: false, message: ERROR_MESSAGES.NOT_FOUND, latencyMs };
    if (res.code === 'NETWORK_ERROR' || res.code === 'TIMEOUT') return { ok: false, message: ERROR_MESSAGES.NETWORK_ERROR };
    return { ok: false, message: `Sunucu yanıt verdi ama hazır değil (HTTP ${res.status ?? '?'}).`, latencyMs };
  }
  const b = (res.json ?? {}) as Record<string, unknown>;
  if (b.ok !== true) return { ok: false, message: 'Sunucu yanıt verdi ama hazır değil.', latencyMs };
  const f = (b.features ?? {}) as Record<string, unknown>;
  const e = (b.engines ?? {}) as Record<string, unknown>;
  const features: ServerFeatures = {
    // Older Workers (v1.0) only translated: treat missing flags as "translate only".
    translate: f.translate !== false,
    autoDetect: f.autoDetect === true,
    speak: f.speak === true,
    extract: f.extract === true,
    report: f.report === true,
  };
  return {
    ok: true,
    message: 'Sunucu çalışıyor.',
    latencyMs,
    model: typeof b.model === 'string' ? b.model : undefined,
    version: typeof b.version === 'string' ? b.version : undefined,
    engine: typeof b.engine === 'string' ? b.engine : 'm2m100',
    engines: { m2m100: e.m2m100 !== false, azure: e.azure === true },
    features,
    maxChars: typeof b.maxChars === 'number' ? b.maxChars : undefined,
    voice: Array.isArray(b.voice) ? b.voice.filter((v): v is string => typeof v === 'string') : [],
    ...(typeof b.voiceReady === 'boolean' ? { voiceReady: b.voiceReady } : {}),
  };
}
