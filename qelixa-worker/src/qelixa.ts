/**
 * Qelixa Translate Pro — API for the mobile app (Cloudflare Worker).
 *
 *   GET  /v1/health                                          →  { ok, engines, features, … }
 *   POST /v1/translate  { text, source_lang, target_lang }    →  { ok, data: { translated_text, … } }
 *   POST /v1/speak      { text, lang, gender?, rate? }        →  audio/mpeg  (Microsoft neural voice)
 *   POST /v1/extract    { url }                               →  { ok, data: { title, text, … } }
 *   POST /v1/report     { reason, source, translated, … }     →  { ok }   (stored by the Qelixa server, 90 days)
 *   GET  /privacy · /terms · /data-deletion                   →  public legal pages (Google Play)
 *
 * `handleQelixa` returns null for any other path, so it can be dropped into an existing Worker.
 */
import { ApiError, baseHeaders, clientKey, corsHeaders, errorResponse, json, readJsonObject, type Ctx, type QelixaEnv, type RateLimiter } from './http';
import { handleExtract } from './extract';
import { legalPage } from './legal';
import { handleReport } from './report';
import { handleSpeak, serverUrl, speechProviders, warmVoiceService } from './speak';
import { engineOrder, handleTranslate, maxChars, MODEL } from './translate';

export const VERSION = '1.2.0';

export { errorResponse, upstream, ApiError, type QelixaEnv, type ErrorCode, type AiBinding, type RateLimiter } from './http';
export { MODEL, AZURE_MODEL, CHUNK_CHARS, DEFAULT_MAX_CHARS, LANGUAGES, splitText, classifyAiError, engineOrder, type Segment } from './translate';
export { VOICES, SPEAK_MAX_CHARS, buildSsml, escapeXml, speechProviders, serverUrl } from './speak';
export { privacyHtml, termsHtml, dataDeletionHtml, POLICY_DATE } from './legal';
export { REPORT_REASONS } from './report';
export { htmlToText, normalizeUrl, isBlockedHost, decodeEntities, cutAtBoundary, sniffCharset, EXTRACT_MAX_CHARS } from './extract';

type Route = '/v1/health' | '/v1/translate' | '/v1/speak' | '/v1/extract' | '/v1/report';
const ROUTES = new Set<string>(['/v1/health', '/v1/translate', '/v1/speak', '/v1/extract', '/v1/report']);
const BODY_LIMITS: Record<Exclude<Route, '/v1/health'>, number> = {
  '/v1/translate': 64 * 1024,
  '/v1/speak': 32 * 1024,
  '/v1/extract': 4 * 1024,
  '/v1/report': 32 * 1024,
};

function limiterFor(route: Route, env: QelixaEnv): RateLimiter | undefined {
  if (route === '/v1/speak') return env.SPEAK_LIMITER ?? env.TRANSLATE_LIMITER;
  if (route === '/v1/extract' || route === '/v1/report') return env.EXTRACT_LIMITER ?? env.TRANSLATE_LIMITER;
  return env.TRANSLATE_LIMITER;
}

export function healthInfo(env: QelixaEnv) {
  const order = engineOrder(env);
  const voices = speechProviders(env);
  return {
    ok: true,
    service: 'qelixa-api',
    version: VERSION,
    model: MODEL,
    aiBinding: !!env.AI,
    engine: order[0] ?? 'm2m100',
    engines: { m2m100: !!env.AI, azure: !!env.AZURE_TRANSLATOR_KEY?.trim() },
    features: {
      translate: !!env.AI || !!env.AZURE_TRANSLATOR_KEY?.trim(),
      autoDetect: order.includes('azure'),
      speak: voices.length > 0,
      extract: true,
      report: !!serverUrl(env),
    },
    voice: voices,
    maxChars: maxChars(env),
  };
}

export async function handleQelixa(request: Request, env: QelixaEnv, ctx?: Ctx): Promise<Response | null> {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, '') || '/';
  if (request.method === 'GET' || request.method === 'HEAD') {
    const html = legalPage(path, env);
    if (html !== null) {
      return new Response(request.method === 'HEAD' ? null : html, {
        status: 200,
        headers: { ...baseHeaders(null, 'text/html; charset=utf-8'), 'Cache-Control': 'public, max-age=3600', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'" },
      });
    }
  }
  if (!ROUTES.has(path)) return null;
  const route = path as Route;
  const cors = corsHeaders(request, env);

  if (request.method === 'OPTIONS') {
    return cors ? new Response(null, { status: 204, headers: cors }) : new Response(null, { status: 403 });
  }

  if (route === '/v1/health') {
    if (request.method !== 'GET' && request.method !== 'HEAD') return errorResponse(405, 'METHOD_NOT_ALLOWED', cors);
    const info = healthInfo(env);
    if (info.voice.includes('edge')) {
      if (url.searchParams.get('warm') === '1') {
        // The app's splash screen waits for this (≤12 s) so a sleeping voice service is up when needed.
        return json({ ...info, voiceReady: await warmVoiceService(env, 12000) }, 200, cors);
      }
      ctx?.waitUntil(warmVoiceService(env, 30000));
    }
    return json(info, 200, cors);
  }

  if (request.method !== 'POST') return errorResponse(405, 'METHOD_NOT_ALLOWED', cors);
  if (env.APP_KEY && request.headers.get('X-Qelixa-Key') !== env.APP_KEY) return errorResponse(401, 'UNAUTHORIZED', cors);

  const limiter = limiterFor(route, env);
  if (limiter) {
    const { success } = await limiter.limit({ key: `${route}:${clientKey(request)}` });
    if (!success) return errorResponse(429, 'RATE_LIMITED', cors);
  }

  try {
    const body = await readJsonObject(request, BODY_LIMITS[route]);
    if (route === '/v1/translate') return json({ ok: true, data: await handleTranslate(body, env) }, 200, cors);
    if (route === '/v1/speak') return await handleSpeak(body, env, cors);
    if (route === '/v1/report') return json({ ok: true, data: await handleReport(body, env) }, 200, cors);
    return json({ ok: true, data: await handleExtract(body) }, 200, cors);
  } catch (err) {
    if (err instanceof ApiError) return err.toResponse(cors);
    return errorResponse(500, 'UPSTREAM_ERROR', cors, 'Beklenmeyen sunucu hatası.');
  }
}
