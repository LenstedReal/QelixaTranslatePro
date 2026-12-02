import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { AZURE_MODEL, MODEL } from '../src/qelixa';
import { callJson, header, jsonResponse, makeEnv, mockUpstream, postTo } from './helpers';

let restore: (() => void) | null = null;
afterEach(() => {
  restore?.();
  restore = null;
});

/** Fake Microsoft Translator: "[to]text", detects "en" unless told otherwise. */
function fakeTranslator(detect = 'en') {
  const m = mockUpstream((url, _init, body) => {
    const u = new URL(url);
    const to = u.searchParams.get('to');
    const items = JSON.parse(body) as Array<{ Text: string }>;
    return jsonResponse(
      items.map((it) => ({
        ...(u.searchParams.get('from') ? {} : { detectedLanguage: { language: detect, score: 1 } }),
        translations: [{ text: `[${to}]${it.Text}`, to }],
      })),
    );
  });
  restore = m.restore;
  return m;
}

const azureEnv = (over = {}) => makeEnv({ AZURE_TRANSLATOR_KEY: 'k-123', AZURE_TRANSLATOR_REGION: 'westeurope', TRANSLATE_ENGINE: 'auto', ...over });

describe('Microsoft Translator engine (optional, TRANSLATE_ENGINE=auto)', () => {
  it('is NOT used by default: Meta M2M100 stays the only engine even when a key exists', async () => {
    const up = fakeTranslator();
    const { env, calls } = makeEnv({ AZURE_TRANSLATOR_KEY: 'k-123' });
    const { body } = await callJson(env, postTo('/v1/translate', { text: 'Hello', source_lang: 'en', target_lang: 'tr' }));
    assert.equal(body.data.engine, 'm2m100');
    assert.equal(body.data.model, MODEL);
    assert.equal(up.calls.length, 0);
    assert.equal(calls.length, 1);
  });

  it('is used first when its key is configured, with the documented request shape', async () => {
    const up = fakeTranslator();
    const { env, calls } = azureEnv();
    const { res, body } = await callJson(env, postTo('/v1/translate', { text: 'Hello world', source_lang: 'en', target_lang: 'tr' }));
    assert.equal(res.status, 200);
    assert.equal(body.data.translated_text, '[tr]Hello world');
    assert.equal(body.data.engine, 'azure');
    assert.equal(body.data.model, AZURE_MODEL);
    assert.equal(calls.length, 0, 'M2M100 must not be called');
    const c = up.calls[0]!;
    const u = new URL(c.url);
    assert.equal(u.origin + u.pathname, 'https://api.cognitive.microsofttranslator.com/translate');
    assert.equal(u.searchParams.get('api-version'), '3.0');
    assert.equal(u.searchParams.get('from'), 'en');
    assert.equal(u.searchParams.get('to'), 'tr');
    assert.equal(header(c.init, 'Ocp-Apim-Subscription-Key'), 'k-123');
    assert.equal(header(c.init, 'Ocp-Apim-Subscription-Region'), 'westeurope');
    assert.deepEqual(JSON.parse(c.body), [{ Text: 'Hello world' }]);
  });

  it('auto-detects the source language when asked ("auto")', async () => {
    const up = fakeTranslator('de');
    const { env } = azureEnv();
    const { body } = await callJson(env, postTo('/v1/translate', { text: 'Guten Morgen', source_lang: 'auto', target_lang: 'tr' }));
    assert.equal(new URL(up.calls[0]!.url).searchParams.get('from'), null);
    assert.equal(body.data.detected_language, 'de');
    assert.equal(body.data.source_language, 'de');
  });

  it('maps Chinese to zh-Hans and back', async () => {
    const up = fakeTranslator('zh-Hans');
    const { env } = azureEnv();
    const { body } = await callJson(env, postTo('/v1/translate', { text: 'Merhaba', source_lang: 'auto', target_lang: 'zh' }));
    assert.equal(new URL(up.calls[0]!.url).searchParams.get('to'), 'zh-Hans');
    assert.equal(body.data.detected_language, 'zh');
  });

  it('keeps blank lines and line breaks exactly', async () => {
    fakeTranslator();
    const { env } = azureEnv();
    const { body } = await callJson(env, postTo('/v1/translate', { text: 'Title\n\nFirst line\nSecond line', source_lang: 'en', target_lang: 'tr' }));
    assert.equal(body.data.translated_text, '[tr]Title\n\n[tr]First line\n[tr]Second line');
  });

  it('sends at most 25 texts per request', async () => {
    const up = fakeTranslator();
    const { env } = azureEnv();
    const text = Array.from({ length: 30 }, (_, i) => `Paragraph ${i}.`).join('\n\n');
    const { body } = await callJson(env, postTo('/v1/translate', { text, source_lang: 'en', target_lang: 'tr' }));
    assert.equal(up.calls.length, 2);
    for (const c of up.calls) assert.ok(JSON.parse(c.body).length <= 25);
    assert.equal(body.data.translated_text.replace(/\[tr\]/g, ''), text);
  });

  it('falls back to M2M100 when the free quota is used up (403001)', async () => {
    const m = mockUpstream(() => jsonResponse({ error: { code: 403001, message: 'quota' } }, 403));
    restore = m.restore;
    const { env, calls } = azureEnv();
    const { res, body } = await callJson(env, postTo('/v1/translate', { text: 'Hello', source_lang: 'en', target_lang: 'tr' }));
    assert.equal(res.status, 200);
    assert.equal(body.data.engine, 'm2m100');
    assert.equal(body.data.model, MODEL);
    assert.equal(calls.length, 1);
  });

  it('falls back to M2M100 with the app hint when "auto" was requested', async () => {
    const m = mockUpstream(() => new Response('oops', { status: 503 }));
    restore = m.restore;
    const { env, calls } = azureEnv();
    const { body } = await callJson(env, postTo('/v1/translate', { text: 'Hello', source_lang: 'auto', source_hint: 'en', target_lang: 'tr' }));
    assert.equal(body.data.engine, 'm2m100');
    assert.equal(body.data.source_language, 'en');
    assert.equal(calls[0]?.input.source_lang, 'en');
  });

  it('reports the Microsoft error when "auto" cannot fall back (no hint)', async () => {
    const m = mockUpstream(() => jsonResponse({ error: { code: 403001 } }, 403));
    restore = m.restore;
    const { env } = azureEnv();
    const { res, body } = await callJson(env, postTo('/v1/translate', { text: 'Hello', source_lang: 'auto', target_lang: 'tr' }));
    assert.equal(res.status, 429);
    assert.equal(body.error.code, 'QUOTA_EXCEEDED');
  });

  it('falls back when Microsoft returns malformed data or times out', async () => {
    let n = 0;
    const m = mockUpstream(() => {
      n++;
      if (n === 1) return jsonResponse({ unexpected: true });
      const e = new Error('The operation was aborted due to timeout');
      e.name = 'TimeoutError';
      throw e;
    });
    restore = m.restore;
    const { env } = azureEnv();
    const a = await callJson(env, postTo('/v1/translate', { text: 'One', source_lang: 'en', target_lang: 'tr' }));
    const b = await callJson(env, postTo('/v1/translate', { text: 'Two', source_lang: 'en', target_lang: 'tr' }));
    assert.equal(a.body.data.engine, 'm2m100');
    assert.equal(b.body.data.engine, 'm2m100');
  });

  it('TRANSLATE_ENGINE=m2m100 never calls Microsoft', async () => {
    const up = fakeTranslator();
    const { env } = azureEnv({ TRANSLATE_ENGINE: 'm2m100' });
    const { body } = await callJson(env, postTo('/v1/translate', { text: 'Hello', source_lang: 'en', target_lang: 'tr' }));
    assert.equal(body.data.engine, 'm2m100');
    assert.equal(up.calls.length, 0);
  });

  it('a wrong key surfaces as UPSTREAM_AUTH when there is nothing to fall back to', async () => {
    const m = mockUpstream(() => jsonResponse({ error: { code: 401000 } }, 401));
    restore = m.restore;
    const { env } = makeEnv({ AZURE_TRANSLATOR_KEY: 'bad', TRANSLATE_ENGINE: 'azure' });
    const { res, body } = await callJson(env, postTo('/v1/translate', { text: 'Hello', source_lang: 'en', target_lang: 'tr' }));
    assert.equal(res.status, 502);
    assert.equal(body.error.code, 'UPSTREAM_AUTH');
  });

  it('health shows which engines and features are active', async () => {
    const plain = await callJson(makeEnv().env, new Request('https://x.dev/v1/health'));
    assert.deepEqual(plain.body.engines, { m2m100: true, azure: false });
    assert.equal(plain.body.engine, 'm2m100');
    assert.equal(plain.body.features.autoDetect, false);
    assert.equal(plain.body.features.speak, false);
    assert.equal(plain.body.features.extract, true);
    const full = await callJson(azureEnv({ AZURE_SPEECH_KEY: 's', AZURE_SPEECH_REGION: 'westeurope' }).env, new Request('https://x.dev/v1/health'));
    assert.equal(full.body.engine, 'azure');
    assert.equal(full.body.features.autoDetect, true);
    assert.equal(full.body.features.speak, true);
    assert.equal(JSON.stringify(full.body).includes('k-123'), false, 'keys must never leak');
  });
});
