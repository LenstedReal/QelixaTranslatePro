import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import worker from '../src/index';
import { CHUNK_CHARS, classifyAiError, handleQelixa, MODEL, splitText, type QelixaEnv } from '../src/qelixa';

type Call = { model: string; input: Record<string, unknown> };

function makeEnv(overrides: Partial<QelixaEnv> = {}, ai?: (input: Record<string, unknown>) => unknown) {
  const calls: Call[] = [];
  let active = 0;
  let maxActive = 0;
  const env: QelixaEnv = {
    AI: {
      async run(model, input) {
        calls.push({ model, input });
        active++;
        maxActive = Math.max(maxActive, active);
        await new Promise((r) => setTimeout(r, 5));
        active--;
        if (ai) return ai(input);
        return { translated_text: `[${input.target_lang}]${input.text}` };
      },
    },
    ...overrides,
  };
  return { env, calls, maxActive: () => maxActive };
}

const post = (body: unknown, headers: Record<string, string> = {}) =>
  new Request('https://api.example.com/v1/translate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });

async function call(env: QelixaEnv, req: Request) {
  const res = await worker.fetch(req, env);
  const text = await res.text();
  return { res, body: text ? JSON.parse(text) : null };
}

describe('health & routing', () => {
  it('GET /v1/health reports the model', async () => {
    const { env } = makeEnv();
    const { res, body } = await call(env, new Request('https://x.dev/v1/health'));
    assert.equal(res.status, 200);
    assert.equal(body.ok, true);
    assert.equal(body.model, MODEL);
    assert.equal(res.headers.get('cache-control'), 'no-store');
  });
  it('POST /v1/health is rejected with 405', async () => {
    const { env } = makeEnv();
    const { res, body } = await call(env, new Request('https://x.dev/v1/health', { method: 'POST' }));
    assert.equal(res.status, 405);
    assert.equal(body.error.code, 'METHOD_NOT_ALLOWED');
  });
  it('unknown paths return null from handleQelixa (mergeable) and 404 from the default Worker', async () => {
    const { env } = makeEnv();
    assert.equal(await handleQelixa(new Request('https://x.dev/other'), env), null);
    const { res, body } = await call(env, new Request('https://x.dev/other'));
    assert.equal(res.status, 404);
    assert.equal(body.error.code, 'NOT_FOUND');
  });
  it('trailing slash is accepted', async () => {
    const { env } = makeEnv();
    const { res } = await call(env, new Request('https://x.dev/v1/health/'));
    assert.equal(res.status, 200);
  });
  it('GET /v1/translate → 405', async () => {
    const { env } = makeEnv();
    const { res } = await call(env, new Request('https://x.dev/v1/translate'));
    assert.equal(res.status, 405);
  });
});

describe('translate: happy path', () => {
  it('translates with explicit ISO codes and returns both key styles', async () => {
    const { env, calls } = makeEnv();
    const { res, body } = await call(env, post({ text: '  Hello world  ', source_lang: 'EN', target_lang: 'tr' }));
    assert.equal(res.status, 200);
    assert.equal(body.ok, true);
    assert.equal(body.data.translated_text, '[tr]Hello world');
    assert.equal(body.data.translatedText, '[tr]Hello world');
    assert.equal(body.data.model, MODEL);
    assert.equal(calls.length, 1);
    assert.equal(calls[0]?.model, MODEL);
    assert.deepEqual(calls[0]?.input, { text: 'Hello world', source_lang: 'en', target_lang: 'tr' });
  });
  it('accepts camelCase / long field names too', async () => {
    const { env } = makeEnv();
    const a = await call(env, post({ text: 'Hi there', sourceLanguage: 'en', targetLanguage: 'de' }));
    const b = await call(env, post({ text: 'Hi there', source_language: 'en', target_language: 'fr' }));
    assert.equal(a.body.data.translated_text, '[de]Hi there');
    assert.equal(b.body.data.translated_text, '[fr]Hi there');
  });
  it('same source and target returns text unchanged without calling the model', async () => {
    const { env, calls } = makeEnv();
    const { body } = await call(env, post({ text: 'Merhaba', source_lang: 'tr', target_lang: 'tr' }));
    assert.equal(body.data.translated_text, 'Merhaba');
    assert.equal(calls.length, 0);
  });
  it('keeps line breaks and blank lines exactly', async () => {
    const { env, calls } = makeEnv();
    const { body } = await call(env, post({ text: 'Good morning.\n\nHow are you?\nFine.', source_lang: 'en', target_lang: 'tr' }));
    assert.equal(body.data.translated_text, '[tr]Good morning.\n\n[tr]How are you?\n[tr]Fine.');
    assert.equal(calls.length, 3);
  });
  it('splits long paragraphs into model-sized chunks at sentence boundaries', async () => {
    const { env, calls } = makeEnv();
    const sentence = 'This is a reasonably long sentence about translation quality. ';
    const text = sentence.repeat(20).trim();
    const { body } = await call(env, post({ text, source_lang: 'en', target_lang: 'tr' }));
    assert.ok(calls.length >= 2, 'expected several chunks');
    for (const c of calls) assert.ok(String(c.input.text).length <= CHUNK_CHARS);
    const rebuilt = body.data.translated_text.replace(/\[tr\]/g, '');
    assert.equal(rebuilt, text);
  });
  it('bounds the number of model calls for many tiny lines', async () => {
    const { env, calls } = makeEnv();
    const text = Array.from({ length: 120 }, (_, i) => `L${i}`).join('\n');
    const { res } = await call(env, post({ text, source_lang: 'en', target_lang: 'tr' }));
    assert.equal(res.status, 200);
    assert.ok(calls.length <= 40, `too many AI calls: ${calls.length}`);
  });
  it('runs at most 3 model calls in parallel', async () => {
    const m = makeEnv();
    const text = Array.from({ length: 12 }, (_, i) => `Sentence number ${i}.`).join('\n');
    await call(m.env, post({ text, source_lang: 'en', target_lang: 'tr' }));
    assert.ok(m.maxActive() <= 3, `max parallel ${m.maxActive()}`);
  });
});

describe('translate: validation', () => {
  it('rejects empty / whitespace text', async () => {
    const { env } = makeEnv();
    const { res, body } = await call(env, post({ text: '   ', source_lang: 'en', target_lang: 'tr' }));
    assert.equal(res.status, 400);
    assert.equal(body.error.code, 'EMPTY_TEXT');
  });
  it('rejects text over MAX_CHARS', async () => {
    const { env } = makeEnv({ MAX_CHARS: '100' });
    const { res, body } = await call(env, post({ text: 'a'.repeat(101), source_lang: 'en', target_lang: 'tr' }));
    assert.equal(res.status, 413);
    assert.equal(body.error.code, 'TEXT_TOO_LONG');
  });
  it('rejects missing or "auto" source language (M2M100 would silently assume English)', async () => {
    const { env, calls } = makeEnv();
    const a = await call(env, post({ text: 'Hola', target_lang: 'tr' }));
    const b = await call(env, post({ text: 'Hola', source_lang: 'auto', target_lang: 'tr' }));
    assert.equal(a.res.status, 422);
    assert.equal(b.res.status, 422);
    assert.equal(calls.length, 0);
  });
  it('rejects unsupported language codes', async () => {
    const { env } = makeEnv();
    const { res, body } = await call(env, post({ text: 'Hello', source_lang: 'en', target_lang: 'klingon' }));
    assert.equal(res.status, 422);
    assert.equal(body.error.code, 'UNSUPPORTED_LANGUAGE');
  });
  it('rejects invalid JSON and non-object bodies', async () => {
    const { env } = makeEnv();
    assert.equal((await call(env, post('{not json'))).res.status, 400);
    assert.equal((await call(env, post('[1,2]'))).res.status, 400);
    assert.equal((await call(env, post('null'))).res.status, 400);
  });
  it('rejects oversized bodies', async () => {
    const { env } = makeEnv();
    const { res } = await call(env, post({ text: 'x'.repeat(70 * 1024), source_lang: 'en', target_lang: 'tr' }));
    assert.equal(res.status, 413);
  });
});

describe('translate: protection', () => {
  it('requires X-Qelixa-Key when APP_KEY is configured', async () => {
    const { env } = makeEnv({ APP_KEY: 's3cret' });
    assert.equal((await call(env, post({ text: 'Hi you', source_lang: 'en', target_lang: 'tr' }))).res.status, 401);
    assert.equal((await call(env, post({ text: 'Hi you', source_lang: 'en', target_lang: 'tr' }, { 'X-Qelixa-Key': 'nope' }))).res.status, 401);
    assert.equal((await call(env, post({ text: 'Hi you', source_lang: 'en', target_lang: 'tr' }, { 'X-Qelixa-Key': 's3cret' }))).res.status, 200);
  });
  it('applies the rate limiter per client IP', async () => {
    const keys: string[] = [];
    const { env, calls } = makeEnv({ TRANSLATE_LIMITER: { async limit({ key }) { keys.push(key); return { success: false }; } } });
    const { res, body } = await call(env, post({ text: 'Hi you', source_lang: 'en', target_lang: 'tr' }, { 'CF-Connecting-IP': '203.0.113.9' }));
    assert.equal(res.status, 429);
    assert.equal(body.error.code, 'RATE_LIMITED');
    assert.deepEqual(keys, ['/v1/translate:203.0.113.9']);
    assert.equal(calls.length, 0);
  });
  it('sends no CORS headers by default (mobile only)', async () => {
    const { env } = makeEnv();
    const { res } = await call(env, post({ text: 'Hi you', source_lang: 'en', target_lang: 'tr' }, { Origin: 'https://evil.example' }));
    assert.equal(res.headers.get('access-control-allow-origin'), null);
    const pre = await worker.fetch(new Request('https://x.dev/v1/translate', { method: 'OPTIONS', headers: { Origin: 'https://evil.example' } }), env);
    assert.equal(pre.status, 403);
  });
  it('allows configured origins', async () => {
    const { env } = makeEnv({ ALLOWED_ORIGINS: 'https://ok.example' });
    const pre = await worker.fetch(new Request('https://x.dev/v1/translate', { method: 'OPTIONS', headers: { Origin: 'https://ok.example' } }), env);
    assert.equal(pre.status, 204);
    assert.equal(pre.headers.get('access-control-allow-origin'), 'https://ok.example');
  });
});

describe('translate: model errors', () => {
  const failing = (message: string) => makeEnv({}, () => { throw new Error(message); });
  it('maps quota exhaustion to QUOTA_EXCEEDED', async () => {
    const { res, body } = await call(failing('3036: you have used up your daily free allocation of 10,000 neurons').env, post({ text: 'Hi you', source_lang: 'en', target_lang: 'tr' }));
    assert.equal(res.status, 429);
    assert.equal(body.error.code, 'QUOTA_EXCEEDED');
  });
  it('maps capacity errors to RATE_LIMITED', async () => {
    const { body } = await call(failing('3040: Capacity temporarily exceeded').env, post({ text: 'Hi you', source_lang: 'en', target_lang: 'tr' }));
    assert.equal(body.error.code, 'RATE_LIMITED');
  });
  it('maps timeouts to TIMEOUT and other failures to UPSTREAM_ERROR', async () => {
    assert.equal((await call(failing('Request timed out').env, post({ text: 'Hi you', source_lang: 'en', target_lang: 'tr' }))).res.status, 504);
    const other = await call(failing('boom').env, post({ text: 'Hi you', source_lang: 'en', target_lang: 'tr' }));
    assert.equal(other.res.status, 502);
    assert.equal(other.body.error.code, 'UPSTREAM_ERROR');
  });
  it('flags malformed model output instead of returning an empty translation', async () => {
    const { env } = makeEnv({}, () => ({ result: 'nothing useful' }));
    const { res, body } = await call(env, post({ text: 'Hi you', source_lang: 'en', target_lang: 'tr' }));
    assert.equal(res.status, 502);
    assert.equal(body.error.code, 'MALFORMED_RESPONSE');
  });
  it('reports a missing AI binding clearly', async () => {
    const { res, body } = await call({} as QelixaEnv, post({ text: 'Hi you', source_lang: 'en', target_lang: 'tr' }));
    assert.equal(res.status, 500);
    assert.match(body.error.message, /AI/);
  });
  it('classifyAiError is stable for unknown inputs', () => {
    assert.deepEqual(classifyAiError(undefined), { status: 502, code: 'UPSTREAM_ERROR' });
  });
});

describe('splitText', () => {
  it('round-trips text exactly when segments are joined', () => {
    const samples = ['Tek satır.', 'a\nb\n\nc', '  girinti\n\tsekme', 'İlk cümle. İkinci cümle! Üçüncü?', '日本語の文章です。次の文です。', 'x'.repeat(1200)];
    for (const s of samples) assert.equal(splitText(s, 50).map((p) => p.text).join(''), s.replace(/\s+$/, (m) => m));
  });
});
