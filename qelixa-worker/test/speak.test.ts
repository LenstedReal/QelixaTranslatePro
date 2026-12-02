import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import worker from '../src/index';
import { buildSsml, SPEAK_MAX_CHARS, VOICES } from '../src/qelixa';
import { callJson, header, makeEnv, mockUpstream, postTo } from './helpers';

let restore: (() => void) | null = null;
afterEach(() => {
  restore?.();
  restore = null;
});

const MP3 = new Uint8Array(2048).fill(0xff);
const speechEnv = (over = {}) => makeEnv({ AZURE_SPEECH_KEY: 'speech-key', AZURE_SPEECH_REGION: 'westeurope', ...over });

function fakeSpeech(status = 200, bytes: Uint8Array = MP3) {
  const m = mockUpstream(() => new Response(status === 200 ? bytes : 'err', { status, headers: { 'Content-Type': 'audio/mpeg' } }));
  restore = m.restore;
  return m;
}

describe('POST /v1/speak (Microsoft neural voices)', () => {
  it('returns 501 NOT_CONFIGURED until the key and region are set', async () => {
    const a = await callJson(makeEnv().env, postTo('/v1/speak', { text: 'Merhaba', lang: 'tr' }));
    assert.equal(a.res.status, 501);
    assert.equal(a.body.error.code, 'NOT_CONFIGURED');
    const b = await callJson(makeEnv({ AZURE_SPEECH_KEY: 'k', AZURE_SPEECH_REGION: 'west europe' }).env, postTo('/v1/speak', { text: 'Merhaba', lang: 'tr' }));
    assert.equal(b.res.status, 501, 'an invalid region must not be used to build a host name');
  });

  it('calls the regional endpoint with the documented headers and returns MP3 audio', async () => {
    const up = fakeSpeech();
    const { env } = speechEnv();
    const res = await worker.fetch(postTo('/v1/speak', { text: 'Merhaba dünya', lang: 'tr' }), env);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('content-type'), 'audio/mpeg');
    assert.equal(res.headers.get('x-qelixa-voice'), 'tr-TR-EmelNeural');
    assert.equal((await res.arrayBuffer()).byteLength, MP3.byteLength);
    const c = up.calls[0]!;
    assert.equal(c.url, 'https://westeurope.tts.speech.microsoft.com/cognitiveservices/v1');
    assert.equal(header(c.init, 'Ocp-Apim-Subscription-Key'), 'speech-key');
    assert.equal(header(c.init, 'Content-Type'), 'application/ssml+xml');
    assert.equal(header(c.init, 'X-Microsoft-OutputFormat'), 'audio-24khz-48kbitrate-mono-mp3');
    assert.ok(header(c.init, 'User-Agent'));
    assert.match(c.body, /<voice name="tr-TR-EmelNeural">/);
    assert.match(c.body, /xml:lang="tr-TR"/);
    assert.match(c.body, /Merhaba dünya/);
  });

  it('picks the male voice and clamps the speaking rate', async () => {
    const up = fakeSpeech();
    const { env } = speechEnv();
    await worker.fetch(postTo('/v1/speak', { text: 'Hello', lang: 'en', gender: 'male', rate: 80 }), env);
    assert.match(up.calls[0]!.body, /en-US-GuyNeural/);
    assert.match(up.calls[0]!.body, /rate="\+50%"/);
    await worker.fetch(postTo('/v1/speak', { text: 'Hello', lang: 'en', rate: -20 }), env);
    assert.match(up.calls[1]!.body, /rate="-20%"/);
  });

  it('has a female and a male voice for all 20 app languages', () => {
    assert.equal(Object.keys(VOICES).length, 20);
    for (const [lang, v] of Object.entries(VOICES)) {
      assert.match(v.female, new RegExp(`^${v.locale}-[A-Za-z]+Neural$`), lang);
      assert.match(v.male, new RegExp(`^${v.locale}-[A-Za-z]+Neural$`), lang);
      assert.notEqual(v.female, v.male);
    }
  });

  it('escapes XML and turns line breaks into pauses', () => {
    const ssml = buildSsml('Tom & Jerry <3 "quote"\nline two\n\nnew paragraph', 'en-US-JennyNeural', 'en-US', 0);
    assert.match(ssml, /Tom &amp; Jerry &lt;3 &quot;quote&quot;/);
    assert.match(ssml, /line two/);
    assert.match(ssml, /<break time="250ms"\/>line two/);
    assert.match(ssml, /<break time="450ms"\/>new paragraph/);
    assert.equal(ssml.includes('<3'), false);
    assert.match(ssml, /rate="\+0%"/);
  });

  it('validates input', async () => {
    fakeSpeech();
    const { env } = speechEnv();
    assert.equal((await callJson(env, postTo('/v1/speak', { text: '  ', lang: 'tr' }))).res.status, 400);
    assert.equal((await callJson(env, postTo('/v1/speak', { text: 'Hi', lang: 'xx' }))).res.status, 422);
    assert.equal((await callJson(env, postTo('/v1/speak', { text: 'a'.repeat(SPEAK_MAX_CHARS + 1), lang: 'tr' }))).res.status, 413);
    assert.equal((await callJson(env, new Request('https://x.dev/v1/speak'))).res.status, 405);
  });

  it('maps Microsoft errors so the app can fall back to the phone voice', async () => {
    const cases: Array<[number, number, string]> = [
      [401, 502, 'UPSTREAM_AUTH'],
      [403, 429, 'QUOTA_EXCEEDED'],
      [429, 429, 'RATE_LIMITED'],
      [500, 502, 'UPSTREAM_ERROR'],
    ];
    for (const [upstreamStatus, status, code] of cases) {
      fakeSpeech(upstreamStatus);
      const { res, body } = await callJson(speechEnv().env, postTo('/v1/speak', { text: 'Merhaba', lang: 'tr' }));
      assert.equal(res.status, status, `upstream ${upstreamStatus}`);
      assert.equal(body.error.code, code);
      restore?.();
    }
  });

  it('treats an empty 200 answer as an error instead of returning silent audio', async () => {
    fakeSpeech(200, new Uint8Array(0));
    const { res, body } = await callJson(speechEnv().env, postTo('/v1/speak', { text: 'Merhaba', lang: 'tr' }));
    assert.equal(res.status, 502);
    assert.equal(body.error.code, 'MALFORMED_RESPONSE');
  });

  it('uses its own rate limiter and counter key', async () => {
    fakeSpeech();
    const keys: string[] = [];
    const { env } = speechEnv({ SPEAK_LIMITER: { async limit({ key }: { key: string }) { keys.push(key); return { success: false }; } } });
    const { res } = await callJson(env, postTo('/v1/speak', { text: 'Merhaba', lang: 'tr' }, { 'CF-Connecting-IP': '198.51.100.7' }));
    assert.equal(res.status, 429);
    assert.deepEqual(keys, ['/v1/speak:198.51.100.7']);
  });

  it('requires the app key when APP_KEY is set', async () => {
    fakeSpeech();
    const { env } = speechEnv({ APP_KEY: 'abc' });
    assert.equal((await callJson(env, postTo('/v1/speak', { text: 'Merhaba', lang: 'tr' }))).res.status, 401);
    const ok = await worker.fetch(postTo('/v1/speak', { text: 'Merhaba', lang: 'tr' }, { 'X-Qelixa-Key': 'abc' }), env);
    assert.equal(ok.status, 200);
  });
});

describe('POST /v1/speak via the Edge voice service (edge-tts)', () => {
  const edgeEnv = (over = {}) => makeEnv({ QELIXA_SERVER_URL: 'https://qelixa-voice.example.com/', ...over });

  it('forwards text, voice and rate to the voice service and returns its MP3', async () => {
    const m = mockUpstream(() => new Response(MP3, { status: 200, headers: { 'Content-Type': 'audio/mpeg' } }));
    restore = m.restore;
    const res = await worker.fetch(postTo('/v1/speak', { text: 'Merhaba dünya', lang: 'tr', gender: 'male', rate: -20 }), edgeEnv({ QELIXA_SERVER_KEY: 'vk' }).env);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('content-type'), 'audio/mpeg');
    assert.equal(res.headers.get('x-qelixa-voice-provider'), 'edge');
    assert.equal((await res.arrayBuffer()).byteLength, MP3.byteLength);
    const c = m.calls[0]!;
    assert.equal(c.url, 'https://qelixa-voice.example.com/speak');
    assert.equal(header(c.init, 'X-Server-Key'), 'vk');
    assert.deepEqual(JSON.parse(c.body), { text: 'Merhaba dünya', voice: 'tr-TR-AhmetNeural', rate: -20 });
  });

  it('works without Azure keys (health says speak is available)', async () => {
    const { body } = await callJson(edgeEnv().env, new Request('https://x.dev/v1/health'));
    assert.equal(body.features.speak, true);
    assert.deepEqual(body.voice, ['edge']);
  });

  it('falls back to Azure when the voice service fails, if Azure is configured', async () => {
    const m = mockUpstream((url) =>
      url.startsWith('https://qelixa-voice') ? new Response('boom', { status: 502 }) : new Response(MP3, { status: 200, headers: { 'Content-Type': 'audio/mpeg' } }),
    );
    restore = m.restore;
    const res = await worker.fetch(postTo('/v1/speak', { text: 'Merhaba', lang: 'tr' }), edgeEnv({ AZURE_SPEECH_KEY: 'k', AZURE_SPEECH_REGION: 'westeurope' }).env);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('x-qelixa-voice-provider'), 'azure');
    assert.equal(m.calls.length, 2);
  });

  it('reports a clean error (app then uses the phone voice) when the only provider fails', async () => {
    const cases: Array<[() => Response, number, string]> = [
      [() => new Response('x', { status: 502 }), 502, 'UPSTREAM_ERROR'],
      [() => new Response('x', { status: 401 }), 502, 'UPSTREAM_AUTH'],
      [() => new Response('x', { status: 429 }), 429, 'RATE_LIMITED'],
      [
        () => {
          const e = new Error('The operation was aborted due to timeout');
          e.name = 'TimeoutError';
          throw e;
        },
        504,
        'TIMEOUT',
      ],
      [() => new Response(new Uint8Array(0), { status: 200 }), 502, 'MALFORMED_RESPONSE'],
    ];
    for (const [fn, status, code] of cases) {
      const m = mockUpstream(fn);
      const { res, body } = await callJson(edgeEnv().env, postTo('/v1/speak', { text: 'Merhaba', lang: 'tr' }));
      m.restore();
      assert.equal(res.status, status, code);
      assert.equal(body.error.code, code);
    }
  });

  it('ignores an unsafe voice service address', async () => {
    const { res } = await callJson(makeEnv({ QELIXA_SERVER_URL: 'http://evil.example.com' }).env, postTo('/v1/speak', { text: 'Merhaba', lang: 'tr' }));
    assert.equal(res.status, 501);
  });

  it('health?warm=1 wakes the voice service and reports readiness', async () => {
    const up = mockUpstream((url) => (url === 'https://qelixa-voice.example.com/health' ? new Response('{"ok":true}', { status: 200 }) : new Response('', { status: 404 })));
    restore = up.restore;
    const { body } = await callJson(edgeEnv().env, new Request('https://x.dev/v1/health?warm=1'));
    assert.equal(body.voiceReady, true);
    assert.equal(up.calls[0]?.url, 'https://qelixa-voice.example.com/health');
    restore();
    const down = mockUpstream(() => {
      throw new Error('connect failed');
    });
    restore = down.restore;
    const sleepy = await callJson(edgeEnv().env, new Request('https://x.dev/v1/health?warm=1'));
    assert.equal(sleepy.body.voiceReady, false);
  });

  it('plain health starts the warm-up in the background (waitUntil)', async () => {
    const up = mockUpstream(() => new Response('{"ok":true}', { status: 200 }));
    restore = up.restore;
    const waited: Array<Promise<unknown>> = [];
    const res = await worker.fetch(new Request('https://x.dev/v1/health'), edgeEnv().env, { waitUntil: (p) => waited.push(p) });
    assert.equal(res.status, 200);
    assert.equal(waited.length, 1);
    await Promise.all(waited);
    assert.equal(up.calls[0]?.url, 'https://qelixa-voice.example.com/health');
  });
});
