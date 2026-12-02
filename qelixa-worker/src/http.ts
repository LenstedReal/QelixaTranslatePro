/** Shared HTTP helpers, environment shape and error catalogue for the Qelixa API. */

export interface AiBinding {
  run(model: string, input: Record<string, unknown>): Promise<unknown>;
}

export interface RateLimiter {
  limit(options: { key: string }): Promise<{ success: boolean }>;
}

export interface QelixaEnv {
  /** Workers AI binding (M2M100). */
  AI: AiBinding;
  TRANSLATE_LIMITER?: RateLimiter;
  SPEAK_LIMITER?: RateLimiter;
  EXTRACT_LIMITER?: RateLimiter;
  /** Optional: when set, requests must send the same value in the X-Qelixa-Key header. */
  APP_KEY?: string;
  /** Optional: max characters per translation request (default 4000). */
  MAX_CHARS?: string;
  /** Optional: comma separated browser origins allowed via CORS. Empty = mobile only (no CORS). */
  ALLOWED_ORIGINS?: string;
  /** "m2m100" (default): Meta M2M100 only. "auto": Microsoft Translator first when its key is set, M2M100 as fallback. "azure": Microsoft only. */
  TRANSLATE_ENGINE?: string;
  /** Optional secret: Azure AI Translator key (free F0 tier: 2M characters / month). */
  AZURE_TRANSLATOR_KEY?: string;
  /** Region of the Translator resource, e.g. "westeurope" (leave empty for a global resource). */
  AZURE_TRANSLATOR_REGION?: string;
  /** Optional secret: Azure AI Speech key for neural read-aloud (free F0 tier: 0.5M characters / month). */
  AZURE_SPEECH_KEY?: string;
  /** Region of the Speech resource, e.g. "westeurope". */
  AZURE_SPEECH_REGION?: string;
  /** Address of the Qelixa server on Render (Microsoft Edge voices + reports), e.g. https://qelixa-server.onrender.com */
  QELIXA_SERVER_URL?: string;
  /** Shared secret with the Qelixa server, sent as X-Server-Key (Render generates SERVER_KEY). */
  QELIXA_SERVER_KEY?: string;
  /** Shown on the public privacy / terms pages. */
  SUPPORT_EMAIL?: string;
  DEVELOPER_NAME?: string;
}

/** Minimal ExecutionContext (lets background work finish after the response). */
export interface Ctx {
  waitUntil(promise: Promise<unknown>): void;
}

export type ErrorCode =
  | 'INVALID_REQUEST'
  | 'EMPTY_TEXT'
  | 'TEXT_TOO_LONG'
  | 'UNSUPPORTED_LANGUAGE'
  | 'UNAUTHORIZED'
  | 'NOT_FOUND'
  | 'METHOD_NOT_ALLOWED'
  | 'RATE_LIMITED'
  | 'QUOTA_EXCEEDED'
  | 'UPSTREAM_ERROR'
  | 'TIMEOUT'
  | 'MALFORMED_RESPONSE'
  | 'NOT_CONFIGURED'
  | 'UPSTREAM_AUTH'
  | 'INVALID_URL'
  | 'URL_BLOCKED'
  | 'FETCH_FAILED'
  | 'UNSUPPORTED_CONTENT'
  | 'NO_TEXT_FOUND';

const MESSAGES: Record<ErrorCode, string> = {
  INVALID_REQUEST: 'Geçersiz istek gövdesi (JSON bekleniyor).',
  EMPTY_TEXT: 'Metin boş olamaz.',
  TEXT_TOO_LONG: 'Metin izin verilen uzunluğu aşıyor.',
  UNSUPPORTED_LANGUAGE: 'Desteklenmeyen veya eksik dil kodu.',
  UNAUTHORIZED: 'Geçersiz uygulama anahtarı.',
  NOT_FOUND: 'Adres bulunamadı.',
  METHOD_NOT_ALLOWED: 'Bu adres için yöntem desteklenmiyor.',
  RATE_LIMITED: 'Çok fazla istek. Birkaç saniye sonra tekrar deneyin.',
  QUOTA_EXCEEDED: 'Ücretsiz kullanım kotası doldu.',
  UPSTREAM_ERROR: 'Servis şu an yanıt vermiyor.',
  TIMEOUT: 'Servis zamanında yanıt vermedi.',
  MALFORMED_RESPONSE: 'Servisten beklenmeyen yanıt geldi.',
  NOT_CONFIGURED: 'Bu özellik sunucuda henüz yapılandırılmadı.',
  UPSTREAM_AUTH: 'Sunucudaki servis anahtarı geçersiz veya bölge yanlış.',
  INVALID_URL: 'Geçerli bir http(s) adresi girin.',
  URL_BLOCKED: 'Bu adres güvenlik nedeniyle açılamaz.',
  FETCH_FAILED: 'Sayfa indirilemedi.',
  UNSUPPORTED_CONTENT: 'Bu sayfa metin içermiyor (HTML veya düz metin değil).',
  NO_TEXT_FOUND: 'Sayfada okunabilir metin bulunamadı.',
};

export type Cors = Record<string, string> | null;

export function baseHeaders(cors: Cors, contentType = 'application/json; charset=utf-8'): Record<string, string> {
  return {
    'Content-Type': contentType,
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    ...(cors ?? {}),
  };
}

export function json(body: unknown, status: number, cors: Cors): Response {
  return new Response(JSON.stringify(body), { status, headers: baseHeaders(cors) });
}

export function errorResponse(status: number, code: ErrorCode, cors: Cors, message = MESSAGES[code]): Response {
  return json({ ok: false, error: { code, message } }, status, cors);
}

/** An error that already knows how it should be reported to the client. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: ErrorCode,
    message?: string,
  ) {
    super(message ?? MESSAGES[code]);
  }
  toResponse(cors: Cors): Response {
    return errorResponse(this.status, this.code, cors, this.message);
  }
}

export function corsHeaders(request: Request, env: QelixaEnv): Cors {
  const origin = request.headers.get('Origin');
  if (!origin) return null;
  const allowed = (env.ALLOWED_ORIGINS ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (!allowed.includes(origin) && !allowed.includes('*')) return null;
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, X-Qelixa-Key',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

/** Reads a JSON object body with a hard size cap. Throws ApiError on any problem. */
export async function readJsonObject(request: Request, maxBytes: number): Promise<Record<string, unknown>> {
  const declared = Number(request.headers.get('Content-Length') ?? '0');
  if (declared > maxBytes) throw new ApiError(413, 'TEXT_TOO_LONG');
  let raw: string;
  try {
    raw = await request.text();
  } catch {
    throw new ApiError(400, 'INVALID_REQUEST');
  }
  if (raw.length > maxBytes) throw new ApiError(413, 'TEXT_TOO_LONG');
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new ApiError(400, 'INVALID_REQUEST');
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new ApiError(400, 'INVALID_REQUEST');
  return parsed as Record<string, unknown>;
}

export function clientKey(request: Request): string {
  return request.headers.get('CF-Connecting-IP') ?? 'anonymous';
}

/**
 * Outbound fetch used for Microsoft services and web pages. Tests replace `upstream.fetch`
 * to simulate those services without network access.
 */
export const upstream: { fetch: (input: string, init?: RequestInit) => Promise<Response> } = {
  fetch: (input, init) => fetch(input, init),
};

export function isTimeout(err: unknown): boolean {
  const name = err instanceof Error ? err.name : '';
  const msg = err instanceof Error ? err.message : String(err);
  return name === 'TimeoutError' || name === 'AbortError' || /timed? ?out|timeout/i.test(msg);
}

/** Azure region names are lowercase letters and digits only (e.g. "westeurope"). */
export function validRegion(region: string | undefined): string | null {
  const r = (region ?? '').trim().toLowerCase();
  return /^[a-z0-9]{2,40}$/.test(r) ? r : null;
}
