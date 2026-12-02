import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { cutAtBoundary, decodeEntities, EXTRACT_MAX_CHARS, htmlToText, isBlockedHost, normalizeUrl, sniffCharset } from '../src/qelixa';
import { callJson, makeEnv, mockUpstream, postTo } from './helpers';

let restore: (() => void) | null = null;
afterEach(() => {
  restore?.();
  restore = null;
});

const html = (body: string, head = '<title>Örnek &amp; Başlık</title>') =>
  `<!doctype html><html lang="tr"><head>${head}<style>.x{color:red}</style></head><body>${body}</body></html>`;

function page(content: string | Uint8Array, contentType = 'text/html; charset=utf-8', status = 200, extra: Record<string, string> = {}) {
  return new Response(content, { status, headers: { 'Content-Type': contentType, ...extra } });
}

describe('URL validation', () => {
  it('adds https:// when the scheme is missing and drops the #fragment', () => {
    assert.equal(normalizeUrl('example.com/a?b=1#top').toString(), 'https://example.com/a?b=1');
    assert.equal(normalizeUrl(' http://example.com:8080/x ').toString(), 'http://example.com:8080/x');
  });
  it('rejects non-web schemes and garbage', () => {
    for (const u of ['ftp://example.com', 'javascript:alert(1)', 'file:///etc/passwd', '', 'http://exa mple.com', 'data:text/html,hi']) {
      assert.throws(() => normalizeUrl(u), (e: any) => e.code === 'INVALID_URL' || e.code === 'URL_BLOCKED', u);
    }
  });
  it('blocks private, local and credentialed addresses', () => {
    for (const u of [
      'http://localhost/', 'http://127.0.0.1/', 'http://10.0.0.5/', 'http://192.168.1.1/', 'http://172.20.0.1/',
      'http://169.254.169.254/latest/meta-data', 'http://[::1]/', 'http://[fd00::1]/', 'http://[::ffff:127.0.0.1]/',
      'http://intranet/', 'http://printer.local/', 'http://user:pass@example.com/', 'http://example.com:22/', 'http://2130706433/',
    ]) {
      assert.throws(() => normalizeUrl(u), (e: any) => e.code === 'URL_BLOCKED', u);
    }
    assert.equal(isBlockedHost('www.wikipedia.org'), false);
    assert.equal(isBlockedHost('8.8.8.8'), false);
  });
});

describe('HTML → text', () => {
  it('keeps headings, paragraphs and list items; drops scripts, styles, navigation and footers', () => {
    const r = htmlToText(
      html(`<nav>Menü Ana sayfa</nav><script>alert("x")</script>
        <h1>Büyük Başlık</h1><p>Birinci&nbsp;paragraf <b>kalın</b> yazı.</p><p>İkinci paragraf.</p>
        <ul><li>Elma</li><li>Armut</li></ul><footer>Telif hakkı</footer><button>Paylaş</button>`),
    );
    assert.equal(r.title, 'Örnek & Başlık');
    assert.equal(r.lang, 'tr');
    assert.equal(r.text, 'Büyük Başlık\n\nBirinci paragraf kalın yazı.\n\nİkinci paragraf.\n\n• Elma\n• Armut');
    for (const junk of ['Menü', 'alert', 'Telif', 'Paylaş', 'color:red']) assert.equal(r.text.includes(junk), false, junk);
  });
  it('prefers the <article> when it carries enough text', () => {
    const story = 'Haber metni cümlesi. '.repeat(15);
    const r = htmlToText(html(`<div>Yan menü bağlantıları</div><article><h2>Haber</h2><p>${story}</p></article><div>Reklam</div>`));
    assert.ok(r.text.startsWith('Haber\n\nHaber metni'));
    assert.equal(r.text.includes('Reklam'), false);
  });
  it('decodes named and numeric entities, including Turkish letters', () => {
    assert.equal(decodeEntities('&scedil;&#287;&#x131;&Ouml; &lt;b&gt; AT&T &copy2024 &#0; &#xD800;'), 'şğıÖ <b> AT&T &copy2024  ');
  });
  it('removes hidden elements but not normal text in elements with "hidden" in a class name', () => {
    const r = htmlToText(html('<p>Görünür</p><span hidden>gizli1</span><span aria-hidden="true">gizli2</span><p class="overflow-hidden">Sınıf metni</p>'));
    assert.equal(r.text.includes('gizli'), false);
    assert.ok(r.text.includes('Sınıf metni'));
  });
  it('detects the charset from the header, <meta> or BOM', () => {
    const latin = new TextEncoder().encode('<meta charset="windows-1254"><p>x</p>');
    assert.equal(sniffCharset('text/html; charset=ISO-8859-9', latin), 'iso-8859-9');
    assert.equal(sniffCharset('text/html', latin), 'windows-1254');
    assert.equal(sniffCharset('', new Uint8Array([0xef, 0xbb, 0xbf, 0x41])), 'utf-8');
  });
  it('cuts long text at a paragraph or sentence boundary', () => {
    const t = `${'a'.repeat(70)}\n\n${'b'.repeat(70)}`;
    assert.equal(cutAtBoundary(t, 100), 'a'.repeat(70));
    assert.equal(cutAtBoundary('short', 100), 'short');
  });
});

describe('POST /v1/extract', () => {
  it('returns title and readable text of a page', async () => {
    const m = mockUpstream(() => page(html('<h1>Merhaba</h1><p>Dünya güzel.</p>')));
    restore = m.restore;
    const { res, body } = await callJson(makeEnv().env, postTo('/v1/extract', { url: 'example.com/haber' }));
    assert.equal(res.status, 200);
    assert.equal(body.data.title, 'Örnek & Başlık');
    assert.equal(body.data.text, 'Merhaba\n\nDünya güzel.');
    assert.equal(body.data.url, 'https://example.com/haber');
    assert.equal(body.data.truncated, false);
    assert.equal(m.calls[0]!.init.redirect, 'manual');
  });
  it('decodes legacy Turkish encodings (windows-1254)', async () => {
    // "Çağrı ışık" in windows-1254
    const bytes = new Uint8Array([0x3c, 0x70, 0x3e, 0xc7, 0x61, 0xf0, 0x72, 0xfd, 0x20, 0xfd, 0xfe, 0xfd, 0x6b, 0x3c, 0x2f, 0x70, 0x3e]);
    const m = mockUpstream(() => page(bytes, 'text/html; charset=windows-1254'));
    restore = m.restore;
    const { body } = await callJson(makeEnv().env, postTo('/v1/extract', { url: 'https://eski.example.com' }));
    assert.equal(body.data.text, 'Çağrı ışık');
  });
  it('follows redirects but re-checks every hop', async () => {
    let n = 0;
    const m = mockUpstream((url) => {
      n++;
      if (url === 'https://a.example.com/') return new Response(null, { status: 301, headers: { Location: '/yeni' } });
      if (url === 'https://a.example.com/yeni') return page(html('<p>Taşındı.</p>'));
      return page('?', 'text/plain', 404);
    });
    restore = m.restore;
    const ok = await callJson(makeEnv().env, postTo('/v1/extract', { url: 'https://a.example.com/' }));
    assert.equal(ok.body.data.text, 'Taşındı.');
    assert.equal(ok.body.data.url, 'https://a.example.com/yeni');
    restore();
    const evil = mockUpstream(() => new Response(null, { status: 302, headers: { Location: 'http://169.254.169.254/' } }));
    restore = evil.restore;
    const blocked = await callJson(makeEnv().env, postTo('/v1/extract', { url: 'https://b.example.com/' }));
    assert.equal(blocked.res.status, 403);
    assert.equal(blocked.body.error.code, 'URL_BLOCKED');
    assert.ok(n >= 2);
  });
  it('stops redirect loops', async () => {
    const m = mockUpstream(() => new Response(null, { status: 302, headers: { Location: 'https://loop.example.com/' } }));
    restore = m.restore;
    const { res, body } = await callJson(makeEnv().env, postTo('/v1/extract', { url: 'https://loop.example.com/' }));
    assert.equal(res.status, 502);
    assert.equal(body.error.code, 'FETCH_FAILED');
    assert.ok(m.calls.length <= 6);
  });
  it('rejects non-text content, missing pages, empty pages and timeouts', async () => {
    const cases: Array<[() => Response, number, string]> = [
      [() => page('%PDF', 'application/pdf'), 415, 'UNSUPPORTED_CONTENT'],
      [() => page('nope', 'text/html', 404), 502, 'FETCH_FAILED'],
      [() => page(html('<script>only()</script>')), 422, 'NO_TEXT_FOUND'],
      [
        () => {
          const e = new Error('timeout');
          e.name = 'TimeoutError';
          throw e;
        },
        504,
        'TIMEOUT',
      ],
    ];
    for (const [fn, status, code] of cases) {
      const m = mockUpstream(fn);
      const { res, body } = await callJson(makeEnv().env, postTo('/v1/extract', { url: 'https://c.example.com' }));
      m.restore();
      assert.equal(res.status, status, code);
      assert.equal(body.error.code, code);
    }
  });
  it('accepts plain text and caps very long pages', async () => {
    const para = 'Uzun bir cümle burada yer alıyor. '.repeat(40);
    const long = Array.from({ length: 30 }, () => para).join('\n\n');
    const m = mockUpstream(() => page(long, 'text/plain; charset=utf-8'));
    restore = m.restore;
    const { body } = await callJson(makeEnv().env, postTo('/v1/extract', { url: 'https://d.example.com/metin.txt' }));
    assert.equal(body.data.truncated, true);
    assert.ok(body.data.text.length <= EXTRACT_MAX_CHARS);
    assert.equal(body.data.chars, body.data.text.length);
  });
  it('validates the address before any network access', async () => {
    const m = mockUpstream(() => page('x'));
    restore = m.restore;
    const a = await callJson(makeEnv().env, postTo('/v1/extract', { url: 'http://localhost:8787/' }));
    const b = await callJson(makeEnv().env, postTo('/v1/extract', { url: 42 }));
    assert.equal(a.res.status, 403);
    assert.equal(b.res.status, 400);
    assert.equal(m.calls.length, 0);
  });
});
