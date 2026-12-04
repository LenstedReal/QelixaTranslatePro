import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import worker from '../src/index';
import { callJson, header, jsonResponse, makeEnv, mockUpstream, postTo } from './helpers';

let restore: (() => void) | null = null;
afterEach(() => {
  restore?.();
  restore = null;
});

const serverEnv = (over = {}) => makeEnv({ QELIXA_SERVER_URL: 'https://qelixa-server.example.com', QELIXA_SERVER_KEY: 'sk', ...over });
const report = { reason: 'offensive', source: 'Hello', translated: 'Merhaba', sourceLang: 'en', targetLang: 'tr', note: 'kaba', app: '1.0.0' };

describe('POST /v1/report', () => {
  it('forwards a clean report (no IP / device id) to the Qelixa server with the shared key', async () => {
    const m = mockUpstream(() => jsonResponse({ ok: true }, 201));
    restore = m.restore;
    const { res, body } = await callJson(serverEnv().env, postTo('/v1/report', { ...report, deviceId: 'abc', ip: '1.2.3.4' }, { 'CF-Connecting-IP': '203.0.113.7' }));
    assert.equal(res.status, 200);
    assert.deepEqual(body, { ok: true, data: { stored: true } });
    const c = m.calls[0]!;
    assert.equal(c.url, 'https://qelixa-server.example.com/report');
    assert.equal(header(c.init, 'X-Server-Key'), 'sk');
    const sent = JSON.parse(c.body);
    assert.deepEqual(Object.keys(sent).sort(), ['app', 'note', 'reason', 'source', 'sourceLang', 'targetLang', 'translated']);
    assert.equal(c.body.includes('203.0.113.7'), false);
    assert.equal(c.body.includes('1.2.3.4'), false);
  });

  it('validates the reason and content', async () => {
    const m = mockUpstream(() => jsonResponse({ ok: true }, 201));
    restore = m.restore;
    assert.equal((await callJson(serverEnv().env, postTo('/v1/report', { ...report, reason: 'spam' }))).res.status, 400);
    assert.equal((await callJson(serverEnv().env, postTo('/v1/report', { reason: 'wrong', source: ' ', translated: '' }))).res.status, 400);
    assert.equal(m.calls.length, 0);
  });

  it('maps server problems to clear errors', async () => {
    const cases: Array<[number, number, string]> = [
      [401, 502, 'UPSTREAM_AUTH'],
      [503, 501, 'NOT_CONFIGURED'],
      [429, 429, 'RATE_LIMITED'],
      [500, 502, 'UPSTREAM_ERROR'],
    ];
    for (const [up, status, code] of cases) {
      const m = mockUpstream(() => jsonResponse({ ok: false }, up));
      const { res, body } = await callJson(serverEnv().env, postTo('/v1/report', report));
      m.restore();
      assert.equal(res.status, status, String(up));
      assert.equal(body.error.code, code);
    }
    const { res } = await callJson(makeEnv().env, postTo('/v1/report', report));
    assert.equal(res.status, 501, 'no server configured');
  });

  it('health advertises reports only when the server is configured', async () => {
    assert.equal((await callJson(makeEnv().env, new Request('https://x.dev/v1/health'))).body.features.report, false);
    const m = mockUpstream(() => jsonResponse({ ok: true }));
    restore = m.restore;
    assert.equal((await callJson(serverEnv().env, new Request('https://x.dev/v1/health'))).body.features.report, true);
  });
});

describe('public legal pages (Google Play)', () => {
  it('serves privacy, terms and data deletion pages as HTML', async () => {
    for (const path of ['/privacy', '/terms', '/data-deletion', '/gizlilik']) {
      const res = await worker.fetch(new Request(`https://x.dev${path}`), makeEnv().env);
      assert.equal(res.status, 200, path);
      assert.match(res.headers.get('content-type') ?? '', /text\/html/);
      assert.match(res.headers.get('content-security-policy') ?? '', /default-src 'none'/);
      const html = await res.text();
      assert.match(html, /<!doctype html>/);
      assert.match(html, /Qelixa Translate Pro/);
    }
  });

  it('privacy policy covers what Google Play expects', async () => {
    const html = await (await worker.fetch(new Request('https://x.dev/privacy'), makeEnv({ SUPPORT_EMAIL: 'destek@ornek.com', DEVELOPER_NAME: 'LenstedReal' }).env)).text();
    for (const must of [
      'Hesap yok', 'Saklama süresi', 'Mikrofon', 'Kamera', 'Cloudflare', 'Render', 'MongoDB', 'Microsoft', 'Google', 'InMobi',
      '90 gün', '60 saniye', '13 yaş', 'KVKK', 'Tüm Verilerimi Sil', 'yapay zekâ', 'mailto:destek@ornek.com', 'English summary', 'Meta M2M100',
    ]) {
      assert.ok(html.includes(must), `missing: ${must}`);
    }
    assert.equal(html.includes('Microsoft Translator'), false, 'Microsoft Translator is only mentioned when enabled');
    const withAzure = await (await worker.fetch(new Request('https://x.dev/privacy'), makeEnv({ TRANSLATE_ENGINE: 'auto', AZURE_TRANSLATOR_KEY: 'k' }).env)).text();
    assert.ok(withAzure.includes('Microsoft Translator'));
  });

  it('falls back to the GitHub address when no valid support e-mail is set and escapes values', async () => {
    const html = await (await worker.fetch(new Request('https://x.dev/terms'), makeEnv({ SUPPORT_EMAIL: '<script>', DEVELOPER_NAME: '<b>x</b>' }).env)).text();
    assert.ok(html.includes('https://github.com/LenstedReal'));
    assert.equal(html.includes('<script>'), false);
  });

  it('HEAD works and POST to a page is not handled as a page', async () => {
    const head = await worker.fetch(new Request('https://x.dev/privacy', { method: 'HEAD' }), makeEnv().env);
    assert.equal(head.status, 200);
    assert.equal(await head.text(), '');
    const post = await worker.fetch(new Request('https://x.dev/privacy', { method: 'POST' }), makeEnv().env);
    assert.equal(post.status, 404);
  });
});
