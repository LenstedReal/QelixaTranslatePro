/**
 * POST /v1/translate — text translation.
 *
 * Engines
 *   • m2m100 : Workers AI @cf/meta/m2m100-1.2b (always available through the "AI" binding).
 *   • azure  : Microsoft Translator v3 (optional; used when AZURE_TRANSLATOR_KEY is set).
 *              Higher accuracy, real language auto-detection, free F0 tier of 2M chars/month.
 * Default (TRANSLATE_ENGINE="m2m100"): Meta M2M100 only. With TRANSLATE_ENGINE="auto" Microsoft is
 * tried first when configured and M2M100 takes over automatically if it fails (quota, outage, timeout).
 */
import { ApiError, isTimeout, upstream, validRegion, type ErrorCode, type QelixaEnv } from './http';

export const MODEL = '@cf/meta/m2m100-1.2b';
export const AZURE_MODEL = 'microsoft-translator-v3';
export const DEFAULT_MAX_CHARS = 4000;
export const CHUNK_CHARS = 450;
const AZURE_CHUNK_CHARS = 5000;
const AZURE_BATCH_ITEMS = 25;
const AZURE_BATCH_CHARS = 40000;
const MAX_SEGMENTS = 40;
const CONCURRENCY = 3;
const AZURE_ENDPOINT = 'https://api.cognitive.microsofttranslator.com/translate';

/** ISO 639-1 codes the app offers (all supported by M2M100 and Microsoft Translator). */
export const LANGUAGES = new Set([
  'tr', 'en', 'de', 'fr', 'es', 'it', 'pt', 'nl', 'ru', 'uk', 'pl', 'el', 'sv', 'az', 'ar', 'fa', 'hi', 'ja', 'ko', 'zh',
]);

export type Engine = 'm2m100' | 'azure';

export interface Segment {
  text: string;
  translate: boolean;
}

/**
 * Splits one line into ≤ limit pieces at sentence ends. Returns segments whose texts
 * concatenate back to the exact input (whitespace between groups becomes a separator).
 */
function splitSentences(line: string, limit: number): Segment[] {
  if (line.length <= limit) return [{ text: line, translate: true }];
  const tokens = line.split(/((?<=[.!?…。！？؟।])\s+)/); // [sentence, ws, sentence, ws, …]
  const out: Segment[] = [];
  let buf = '';
  const flush = () => {
    if (buf) out.push({ text: buf, translate: true });
    buf = '';
  };
  for (let i = 0; i < tokens.length; i += 2) {
    const sentence = tokens[i] ?? '';
    const ws = tokens[i + 1] ?? '';
    if (sentence.length > limit) {
      flush();
      const cps = Array.from(sentence);
      for (let j = 0; j < cps.length; j += limit) out.push({ text: cps.slice(j, j + limit).join(''), translate: true });
    } else if (buf && buf.length + sentence.length > limit) {
      flush();
      buf = sentence;
    } else {
      buf += sentence;
    }
    if (ws) {
      const nextLen = (tokens[i + 2] ?? '').length;
      if (buf && buf.length + ws.length + nextLen <= limit) buf += ws;
      else {
        flush();
        out.push({ text: ws, translate: false });
      }
    }
  }
  flush();
  return out;
}

/**
 * Splits text into model-sized segments while keeping every line break (and blank line)
 * as an untranslated separator, so the translated text keeps the original layout.
 */
export function splitText(text: string, limit = CHUNK_CHARS): Segment[] {
  const pieces = text.split(/(\n+)/);
  const segs: Segment[] = [];
  for (const p of pieces) {
    if (!p) continue;
    if (/^\n+$/.test(p)) {
      segs.push({ text: p, translate: false });
      continue;
    }
    const lead = p.match(/^\s*/)?.[0] ?? '';
    const trail = p.match(/\s*$/)?.[0] ?? '';
    const core = p.trim();
    if (lead) segs.push({ text: lead, translate: false });
    if (core) segs.push(...splitSentences(core, limit));
    if (trail && core) segs.push({ text: trail, translate: false });
  }
  // Too many tiny lines: merge neighbours (joined by their newline) to keep the request count bounded.
  if (segs.filter((s) => s.translate).length > MAX_SEGMENTS) {
    const merged: Segment[] = [];
    for (const s of segs) {
      const last = merged[merged.length - 1];
      if (last && last.translate && (s.translate || s.text === '\n') && last.text.length + s.text.length <= limit) {
        last.text += s.text;
      } else merged.push({ ...s });
    }
    return merged;
  }
  return segs;
}

export function classifyAiError(err: unknown): { status: number; code: ErrorCode } {
  const msg = err instanceof Error ? err.message : String(err);
  if (/\b3036\b|neuron|daily free allocation|quota|allocation/i.test(msg)) return { status: 429, code: 'QUOTA_EXCEEDED' };
  if (/\b3040\b|capacity|too many|rate limit/i.test(msg)) return { status: 429, code: 'RATE_LIMITED' };
  if (/timed? ?out|timeout|\b3007\b/i.test(msg)) return { status: 504, code: 'TIMEOUT' };
  return { status: 502, code: 'UPSTREAM_ERROR' };
}

async function runPool<T>(jobs: T[], concurrency: number, work: (job: T) => Promise<void>): Promise<void> {
  let next = 0;
  const lane = async () => {
    while (next < jobs.length) {
      const job = jobs[next++];
      if (job === undefined) return;
      await work(job);
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, jobs.length) }, lane));
}

// ───────────────────────────── M2M100 (Workers AI) ─────────────────────────────

async function m2m100(env: QelixaEnv, segs: Segment[], source: string, target: string): Promise<string[]> {
  if (!env.AI) throw new ApiError(500, 'UPSTREAM_ERROR', 'Worker yapılandırmasında "AI" bağlantısı yok.');
  const out = segs.map((s) => (s.translate ? '' : s.text));
  const jobs = segs.map((s, i) => ({ s, i })).filter((j) => j.s.translate);
  try {
    await runPool(jobs, CONCURRENCY, async (job) => {
      const res = (await env.AI.run(MODEL, { text: job.s.text, source_lang: source, target_lang: target })) as { translated_text?: unknown } | null;
      if (!res || typeof res.translated_text !== 'string') throw new ApiError(502, 'MALFORMED_RESPONSE');
      out[job.i] = res.translated_text;
    });
  } catch (err) {
    if (err instanceof ApiError) throw err;
    const { status, code } = classifyAiError(err);
    throw new ApiError(status, code);
  }
  return out;
}

// ───────────────────────────── Microsoft Translator ─────────────────────────────

const toAzure = (code: string) => (code === 'zh' ? 'zh-Hans' : code);

/** Maps a Microsoft language tag back to the app's ISO 639-1 code ("zh-Hans" → "zh", "pt-PT" → "pt"). */
export function fromAzure(tag: string): string {
  return tag.trim().toLowerCase().split('-')[0] ?? '';
}

function azureError(status: number, code: number | undefined): ApiError {
  if (status === 401) return new ApiError(502, 'UPSTREAM_AUTH');
  if (status === 403) return code === 403001 || code === undefined ? new ApiError(429, 'QUOTA_EXCEEDED') : new ApiError(502, 'UPSTREAM_AUTH');
  if (status === 429) return new ApiError(429, 'RATE_LIMITED');
  if (status === 408) return new ApiError(504, 'TIMEOUT');
  if (status === 400 && code !== undefined && [400019, 400035, 400036].includes(code)) return new ApiError(422, 'UNSUPPORTED_LANGUAGE');
  return new ApiError(502, 'UPSTREAM_ERROR');
}

interface AzureItem {
  detectedLanguage?: { language?: unknown; score?: unknown };
  translations?: Array<{ text?: unknown }>;
}

async function azure(
  env: QelixaEnv,
  segs: Segment[],
  source: string,
  target: string,
): Promise<{ parts: string[]; detected?: string }> {
  const key = env.AZURE_TRANSLATOR_KEY?.trim();
  if (!key) throw new ApiError(501, 'NOT_CONFIGURED');
  const region = env.AZURE_TRANSLATOR_REGION?.trim() ? validRegion(env.AZURE_TRANSLATOR_REGION) : null;
  if (env.AZURE_TRANSLATOR_REGION?.trim() && !region) throw new ApiError(502, 'UPSTREAM_AUTH');

  const out = segs.map((s) => (s.translate ? '' : s.text));
  const items = segs.map((s, i) => ({ s, i })).filter((j) => j.s.translate);
  const batches: Array<typeof items> = [];
  let cur: typeof items = [];
  let chars = 0;
  for (const it of items) {
    if (cur.length && (cur.length >= AZURE_BATCH_ITEMS || chars + it.s.text.length > AZURE_BATCH_CHARS)) {
      batches.push(cur);
      cur = [];
      chars = 0;
    }
    cur.push(it);
    chars += it.s.text.length;
  }
  if (cur.length) batches.push(cur);

  const params = new URLSearchParams({ 'api-version': '3.0', to: toAzure(target) });
  if (source !== 'auto') params.set('from', toAzure(source));
  const headers: Record<string, string> = {
    'Ocp-Apim-Subscription-Key': key,
    'Content-Type': 'application/json; charset=UTF-8',
  };
  if (region) headers['Ocp-Apim-Subscription-Region'] = region;

  const detections: Array<{ lang: string; weight: number }> = [];
  await runPool(batches, CONCURRENCY, async (batch) => {
    let res: Response;
    try {
      res = await upstream.fetch(`${AZURE_ENDPOINT}?${params.toString()}`, {
        method: 'POST',
        headers,
        body: JSON.stringify(batch.map((b) => ({ Text: b.s.text }))),
        signal: AbortSignal.timeout(15000),
      });
    } catch (err) {
      throw isTimeout(err) ? new ApiError(504, 'TIMEOUT') : new ApiError(502, 'UPSTREAM_ERROR');
    }
    if (!res.ok) {
      let code: number | undefined;
      try {
        const e = (await res.json()) as { error?: { code?: unknown } };
        code = typeof e.error?.code === 'number' ? e.error.code : undefined;
      } catch {
        /* body is not JSON */
      }
      throw azureError(res.status, code);
    }
    let data: unknown;
    try {
      data = await res.json();
    } catch {
      throw new ApiError(502, 'MALFORMED_RESPONSE');
    }
    if (!Array.isArray(data) || data.length !== batch.length) throw new ApiError(502, 'MALFORMED_RESPONSE');
    batch.forEach((b, k) => {
      const item = data[k] as AzureItem | undefined;
      const text = item?.translations?.[0]?.text;
      if (typeof text !== 'string') throw new ApiError(502, 'MALFORMED_RESPONSE');
      out[b.i] = text;
      const lang = item?.detectedLanguage?.language;
      if (typeof lang === 'string') detections.push({ lang: fromAzure(lang), weight: b.s.text.length });
    });
  });

  let detected: string | undefined;
  if (source === 'auto' && detections.length) {
    const score = new Map<string, number>();
    for (const d of detections) score.set(d.lang, (score.get(d.lang) ?? 0) + d.weight);
    detected = [...score.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  }
  return { parts: out, detected };
}

// ───────────────────────────── Request handling ─────────────────────────────

export function maxChars(env: QelixaEnv): number {
  const n = Number(env.MAX_CHARS);
  return Number.isFinite(n) && n >= 100 && n <= 20000 ? Math.floor(n) : DEFAULT_MAX_CHARS;
}

/** Engines to try, in order. */
export function engineOrder(env: QelixaEnv): Engine[] {
  const pref = (env.TRANSLATE_ENGINE ?? 'm2m100').trim().toLowerCase();
  const hasAzure = !!env.AZURE_TRANSLATOR_KEY?.trim();
  const hasAi = !!env.AI;
  if (pref === 'm2m100') return ['m2m100'];
  if (pref === 'azure') return hasAzure ? ['azure'] : ['m2m100'];
  const order: Engine[] = [];
  if (hasAzure) order.push('azure');
  if (hasAi || !hasAzure) order.push('m2m100');
  return order;
}

/** Errors after which the next engine is worth trying. */
const FALLBACK_CODES = new Set<ErrorCode>(['QUOTA_EXCEEDED', 'RATE_LIMITED', 'UPSTREAM_ERROR', 'TIMEOUT', 'UPSTREAM_AUTH', 'MALFORMED_RESPONSE', 'NOT_CONFIGURED']);

function normalizeLang(v: unknown): string {
  return typeof v === 'string' ? v.trim().toLowerCase() : '';
}

export interface TranslateResult {
  translated_text: string;
  translatedText: string;
  source_language: string;
  detected_language?: string;
  target_language: string;
  model: string;
  engine: Engine | 'none';
  chunks: number;
}

export async function handleTranslate(body: Record<string, unknown>, env: QelixaEnv): Promise<TranslateResult> {
  const text = typeof body.text === 'string' ? body.text.trim() : '';
  let source = normalizeLang(body.source_lang ?? body.sourceLanguage ?? body.source_language);
  const target = normalizeLang(body.target_lang ?? body.targetLanguage ?? body.target_language);
  const hint = normalizeLang(body.source_hint);
  const limit = maxChars(env);

  if (!text) throw new ApiError(400, 'EMPTY_TEXT', 'Çevrilecek metin boş olamaz.');
  if (text.length > limit) throw new ApiError(413, 'TEXT_TOO_LONG', `Metin en fazla ${limit} karakter olabilir.`);
  if (!LANGUAGES.has(target)) throw new ApiError(422, 'UNSUPPORTED_LANGUAGE');

  const order = engineOrder(env);
  const autoCapable = order.includes('azure');
  if (!source || source === 'auto') {
    if (autoCapable) source = 'auto';
    else if (LANGUAGES.has(hint)) source = hint;
    else throw new ApiError(422, 'UNSUPPORTED_LANGUAGE', 'Kaynak dil açıkça belirtilmelidir.');
  }
  if (source !== 'auto' && !LANGUAGES.has(source)) throw new ApiError(422, 'UNSUPPORTED_LANGUAGE');

  const result = (translated: string, engine: Engine | 'none', chunks: number, src: string, detected?: string): TranslateResult => ({
    translated_text: translated,
    translatedText: translated,
    source_language: src,
    ...(detected ? { detected_language: detected } : {}),
    target_language: target,
    model: engine === 'azure' ? AZURE_MODEL : MODEL,
    engine,
    chunks,
  });

  if (source === target) return result(text, 'none', 0, source);

  let lastError: ApiError | null = null;
  for (const engine of order) {
    try {
      if (engine === 'azure') {
        const segs = splitText(text, AZURE_CHUNK_CHARS);
        const { parts, detected } = await azure(env, segs, source, target);
        const src = source === 'auto' ? (detected ?? 'auto') : source;
        return result(parts.join(''), 'azure', segs.filter((s) => s.translate).length, src, source === 'auto' ? detected : undefined);
      }
      const src = source === 'auto' ? hint : source;
      if (!LANGUAGES.has(src)) throw lastError ?? new ApiError(422, 'UNSUPPORTED_LANGUAGE', 'Kaynak dil açıkça belirtilmelidir.');
      if (src === target) return result(text, 'none', 0, src);
      const segs = splitText(text);
      const parts = await m2m100(env, segs, src, target);
      return result(parts.join(''), 'm2m100', segs.filter((s) => s.translate).length, src);
    } catch (err) {
      const e = err instanceof ApiError ? err : new ApiError(502, 'UPSTREAM_ERROR');
      if (!FALLBACK_CODES.has(e.code)) throw e;
      lastError = e;
    }
  }
  throw lastError ?? new ApiError(502, 'UPSTREAM_ERROR');
}
