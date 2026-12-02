import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { checkHealth, extractUrl, mapHttpError, reportTranslation, speakText, translateText } from '../src/lib/api';

type Call = { url: string; init: RequestInit };
function fakeFetch(handler: (url: string, init: RequestInit) => Response | Promise<Response>) {
  const calls: Call[] = [];
  const f = (async (url: string, init: RequestInit = {}) => {
    calls.push({ url, init });
    return handler(url, init);
  }) as unknown as typeof fetch;
  return { f, calls };
}
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'Content-Type': 'application/json' } });

describe('translateText', () => {
  it('posts ISO codes to /v1/translate and reads the result', async () => {
    const { f, calls } = fakeFetch(() => json({ ok: true, data: { translated_text: 'Merhaba', source_language: 'en', model: '@cf/meta/m2m100-1.2b', engine: 'm2m100' } }));
    const r = await translateText({ baseUrl: 'https://api.test', text: 'Hello', sourceLang: 'en', targetLang: 'tr', fetchImpl: f, appKey: 'k' });
    assert.equal(r.ok, true);
    if (r.ok) {
      assert.equal(r.text, 'Merhaba');
      assert.equal(r.engine, 'm2m100');
      assert.equal(r.model, '@cf/meta/m2m100-1.2b');
    }
    assert.equal(calls[0]?.url, 'https://api.test/v1/translate');
    assert.deepEqual(JSON.parse(String(calls[0]?.init.body)), { text: 'Hello', source_lang: 'en', target_lang: 'tr' });
    assert.equal((calls[0]?.init.headers as Record<string, string>)['X-Qelixa-Key'], 'k');
  });
  it('sends the on-device hint with "auto" and reports the detected language', async () => {
    const { f, calls } = fakeFetch(() => json({ ok: true, data: { translated_text: 'Hallo', source_language: 'en', detected_language: 'en' } }));
    const r = await translateText({ baseUrl: 'https://api.test', text: 'Hello there', sourceLang: 'auto', sourceHint: 'en', targetLang: 'de', fetchImpl: f });
    assert.equal(JSON.parse(String(calls[0]?.init.body)).source_hint, 'en');
    assert.equal(r.ok && r.detectedLang, 'en');
  });
  it('maps errors, retries transient failures once, and never retries fatal ones', async () => {
    let n = 0;
    const flaky = fakeFetch(() => (++n === 1 ? json({ ok: false, error: { code: 'UPSTREAM_ERROR' } }, 502) : json({ ok: true, data: { translated_text: 'ok' } })));
    const r1 = await translateText({ baseUrl: 'https://api.test', text: 'a', sourceLang: 'en', targetLang: 'tr', fetchImpl: flaky.f });
    assert.equal(r1.ok, true);
    assert.equal(flaky.calls.length, 2);
    const quota = fakeFetch(() => json({ ok: false, error: { code: 'QUOTA_EXCEEDED' } }, 429));
    const r2 = await translateText({ baseUrl: 'https://api.test', text: 'a', sourceLang: 'en', targetLang: 'tr', fetchImpl: quota.f });
    assert.equal(r2.ok, false);
    assert.equal(!r2.ok && r2.code, 'QUOTA_EXCEEDED');
    assert.equal(quota.calls.length, 1);
  });
  it('handles missing config, network failure, timeout and cancel', async () => {
    assert.equal((await translateText({ baseUrl: null, text: 'a', sourceLang: 'en', targetLang: 'tr' })).ok, false);
    const down = fakeFetch(() => Promise.reject(new TypeError('Network request failed')));
    const r = await translateText({ baseUrl: 'https://api.test', text: 'a', sourceLang: 'en', targetLang: 'tr', fetchImpl: down.f, retries: 0 });
    assert.equal(!r.ok && r.code, 'NETWORK_ERROR');
    const slow = fakeFetch((_u, init) => new Promise((_res, rej) => init.signal?.addEventListener('abort', () => rej(new Error('aborted')))));
    const t = await translateText({ baseUrl: 'https://api.test', text: 'a', sourceLang: 'en', targetLang: 'tr', fetchImpl: slow.f, retries: 0, timeoutMs: 30 });
    assert.equal(!t.ok && t.code, 'TIMEOUT');
    const ctrl = new AbortController();
    const p = translateText({ baseUrl: 'https://api.test', text: 'a', sourceLang: 'en', targetLang: 'tr', fetchImpl: slow.f, signal: ctrl.signal });
    ctrl.abort();
    const c = await p;
    assert.equal(!c.ok && c.code, 'CANCELLED');
  });
  it('mapHttpError falls back to status codes', () => {
    assert.equal(mapHttpError(404, null), 'NOT_FOUND');
    assert.equal(mapHttpError(413, null), 'TEXT_TOO_LONG');
    assert.equal(mapHttpError(501, null), 'NOT_CONFIGURED');
    assert.equal(mapHttpError(500, { error: { code: 'URL_BLOCKED' } }), 'URL_BLOCKED');
  });
});

describe('speak / extract / report / health', () => {
  it('speakText returns MP3 bytes and the voice name', async () => {
    const { f, calls } = fakeFetch(() => new Response(new Uint8Array([1, 2, 3, 4]), { status: 200, headers: { 'Content-Type': 'audio/mpeg', 'X-Qelixa-Voice': 'tr-TR-EmelNeural' } }));
    const r = await speakText({ baseUrl: 'https://api.test', text: 'Merhaba', lang: 'tr', gender: 'male', rate: -25, fetchImpl: f });
    assert.equal(r.ok, true);
    if (r.ok) {
      assert.equal(r.bytes.byteLength, 4);
      assert.equal(r.voice, 'tr-TR-EmelNeural');
    }
    assert.deepEqual(JSON.parse(String(calls[0]?.init.body)), { text: 'Merhaba', lang: 'tr', gender: 'male', rate: -25 });
  });
  it('speakText turns server errors into codes the app can fall back on', async () => {
    const { f } = fakeFetch(() => json({ ok: false, error: { code: 'NOT_CONFIGURED' } }, 501));
    const r = await speakText({ baseUrl: 'https://api.test', text: 'x', lang: 'tr', fetchImpl: f });
    assert.equal(!r.ok && r.code, 'NOT_CONFIGURED');
  });
  it('extractUrl returns the page', async () => {
    const { f } = fakeFetch(() => json({ ok: true, data: { url: 'https://a.b/c', title: 'T', text: 'Body', truncated: false, lang: 'en' } }));
    const r = await extractUrl({ baseUrl: 'https://api.test', url: 'a.b/c', fetchImpl: f });
    assert.equal(r.ok && r.page.title, 'T');
  });
  it('reportTranslation sends only the report fields', async () => {
    const { f, calls } = fakeFetch(() => json({ ok: true, data: { stored: true } }));
    const r = await reportTranslation({ baseUrl: 'https://api.test', reason: 'offensive', source: 'a', translated: 'b', sourceLang: 'en', targetLang: 'tr', note: 'n', fetchImpl: f });
    assert.equal(r.ok, true);
    assert.deepEqual(Object.keys(JSON.parse(String(calls[0]?.init.body))).sort(), ['app', 'note', 'reason', 'source', 'sourceLang', 'targetLang', 'translated']);
  });
  it('checkHealth reads features and the warm-up flag', async () => {
    const { f, calls } = fakeFetch(() => json({ ok: true, version: '1.2.0', engine: 'm2m100', features: { speak: true, extract: true, report: true }, voice: ['edge'], voiceReady: true }));
    const h = await checkHealth('https://api.test', f, { warm: true });
    assert.equal(calls[0]?.url, 'https://api.test/v1/health?warm=1');
    assert.equal(h.ok, true);
    assert.deepEqual(h.features, { translate: true, autoDetect: false, speak: true, extract: true, report: true });
    assert.equal(h.voiceReady, true);
    const old = fakeFetch(() => json({ ok: true, model: 'm' }));
    const h2 = await checkHealth('https://api.test', old.f);
    assert.equal(h2.features?.speak, false, 'old servers: no voice');
  });
});
