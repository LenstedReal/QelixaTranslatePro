/**
 * POST /v1/report — the in-app "report this translation" button. Google Play requires apps with
 * AI-generated content to let users flag offensive output without leaving the app.
 *
 *   body: { source, translated, sourceLang, targetLang, reason: "wrong" | "offensive" | "other", note?, app? }
 *
 * The Worker stores nothing: it validates the report and forwards it to the Qelixa server (Render),
 * which saves it in MongoDB with a TTL index (deleted automatically after 90 days).
 * No IP address or device identifier is forwarded.
 */
import { ApiError, isTimeout, upstream, type QelixaEnv } from './http';
import { serverHeaders, serverUrl } from './speak';

export const REPORT_REASONS = ['wrong', 'offensive', 'other'] as const;

function clip(v: unknown, max: number): string {
  return typeof v === 'string' ? v.trim().slice(0, max) : '';
}

function lang(v: unknown): string {
  const s = typeof v === 'string' ? v.trim().toLowerCase() : '';
  return /^[a-z]{2,3}$/.test(s) ? s : '?';
}

export async function handleReport(body: Record<string, unknown>, env: QelixaEnv): Promise<{ stored: true }> {
  const reason = typeof body.reason === 'string' && (REPORT_REASONS as readonly string[]).includes(body.reason) ? body.reason : '';
  if (!reason) throw new ApiError(400, 'INVALID_REQUEST', 'Bildirim nedeni seçilmeli.');
  const report = {
    reason,
    sourceLang: lang(body.sourceLang),
    targetLang: lang(body.targetLang),
    source: clip(body.source, 4000),
    translated: clip(body.translated, 6000),
    note: clip(body.note, 500),
    app: clip(body.app, 20),
  };
  if (!report.source && !report.translated) throw new ApiError(400, 'EMPTY_TEXT', 'Bildirilecek çeviri boş.');
  const base = serverUrl(env);
  if (!base) throw new ApiError(501, 'NOT_CONFIGURED', 'Bildirim sunucusu ayarlanmadı.');
  let res: Response;
  try {
    res = await upstream.fetch(`${base}/report`, {
      method: 'POST',
      headers: serverHeaders(env),
      body: JSON.stringify(report),
      signal: AbortSignal.timeout(20000),
    });
  } catch (err) {
    throw isTimeout(err) ? new ApiError(504, 'TIMEOUT', 'Sunucu uyanıyor; birazdan tekrar deneyin.') : new ApiError(502, 'UPSTREAM_ERROR', 'Bildirim sunucusuna ulaşılamadı.');
  }
  if (res.ok) return { stored: true };
  if (res.status === 401) throw new ApiError(502, 'UPSTREAM_AUTH', 'Sunucu anahtarı uyuşmuyor (QELIXA_SERVER_KEY ≠ SERVER_KEY).');
  if (res.status === 429) throw new ApiError(429, 'RATE_LIMITED');
  if (res.status === 503) throw new ApiError(501, 'NOT_CONFIGURED', 'Bildirim veritabanı ayarlanmadı (MONGODB_URI).');
  throw new ApiError(502, 'UPSTREAM_ERROR', 'Bildirim kaydedilemedi.');
}
