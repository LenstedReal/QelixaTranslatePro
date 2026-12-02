/**
 * POST /v1/extract — download a web page and return its readable text.
 *
 *   body: { url }
 *   200 : { ok, data: { url, title, text, chars, truncated, lang } }
 *
 * Only public http(s) addresses are fetched; every redirect hop is re-validated, the download is
 * capped at 2 MB and 10 s, and only HTML / plain text is accepted. Text extraction is a small,
 * dependency-free HTML → text converter (keeps headings, paragraphs and list items as lines).
 */
import { ApiError, isTimeout, upstream } from './http';

export const EXTRACT_MAX_CHARS = 20000;
const MAX_HTML_BYTES = 2_000_000;
const MAX_REDIRECTS = 5;
const ALLOWED_PORTS = new Set(['', '80', '443', '8080', '8443']);

function ipv4Blocked(h: string): boolean {
  const parts = h.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return true;
  const [a, b, c] = parts as [number, number, number, number];
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 192 && b === 0 && c === 0) ||
    (a === 198 && (b === 18 || b === 19)) ||
    a >= 224
  );
}

export function isBlockedHost(hostname: string): boolean {
  const h = hostname.toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '');
  if (!h) return true;
  if (h.includes(':')) {
    // IPv6 literal
    if (h === '::' || h === '::1') return true;
    if (/^f[cd][0-9a-f]{0,2}:/.test(h)) return true; // fc00::/7 unique local
    if (/^fe[89ab][0-9a-f]?:/.test(h)) return true; // fe80::/10 link local
    const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(h);
    if (mapped?.[1]) return ipv4Blocked(mapped[1]);
    if (/^::ffff:/.test(h)) return true;
    return false;
  }
  if (/^\d+(\.\d+){3}$/.test(h)) return ipv4Blocked(h);
  if (!h.includes('.')) return true; // single-label intranet names
  return /(^|\.)(localhost|local|internal|lan|intranet|home\.arpa|corp)$/.test(h);
}

/** Validates and normalises a user-typed address. Adds https:// when no scheme is given. */
export function normalizeUrl(raw: string): URL {
  let s = raw.trim();
  if (!s || s.length > 2048 || /\s/.test(s)) throw new ApiError(400, 'INVALID_URL');
  if (!/^[a-z][a-z0-9+.-]*:/i.test(s)) s = `https://${s}`;
  let u: URL;
  try {
    u = new URL(s);
  } catch {
    throw new ApiError(400, 'INVALID_URL');
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') throw new ApiError(400, 'INVALID_URL');
  if (u.username || u.password) throw new ApiError(403, 'URL_BLOCKED');
  if (isBlockedHost(u.hostname)) throw new ApiError(403, 'URL_BLOCKED');
  if (!ALLOWED_PORTS.has(u.port)) throw new ApiError(403, 'URL_BLOCKED');
  u.hash = '';
  return u;
}

async function fetchPage(start: URL): Promise<{ url: URL; res: Response }> {
  let url = start;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    let res: Response;
    try {
      res = await upstream.fetch(url.toString(), {
        method: 'GET',
        redirect: 'manual',
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; QelixaTranslate/1.1; +https://github.com/LenstedReal/qelixaxx)',
          Accept: 'text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.3',
          'Accept-Language': 'tr,en;q=0.8,*;q=0.5',
        },
        signal: AbortSignal.timeout(10000),
      });
    } catch (err) {
      throw isTimeout(err) ? new ApiError(504, 'TIMEOUT', 'Sayfa zamanında yanıt vermedi.') : new ApiError(502, 'FETCH_FAILED');
    }
    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get('Location');
      if (!loc) throw new ApiError(502, 'FETCH_FAILED');
      let next: string;
      try {
        next = new URL(loc, url).toString();
      } catch {
        throw new ApiError(502, 'FETCH_FAILED');
      }
      url = normalizeUrl(next);
      continue;
    }
    if (!res.ok) throw new ApiError(502, 'FETCH_FAILED', `Sayfa açılamadı (HTTP ${res.status}).`);
    return { url, res };
  }
  throw new ApiError(502, 'FETCH_FAILED', 'Sayfa çok fazla yönlendirme yaptı.');
}

async function readCapped(res: Response, cap: number): Promise<{ bytes: Uint8Array; truncated: boolean }> {
  if (!res.body) {
    const buf = new Uint8Array(await res.arrayBuffer());
    return buf.length > cap ? { bytes: buf.slice(0, cap), truncated: true } : { bytes: buf, truncated: false };
  }
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  let truncated = false;
  for (;;) {
    const { done, value } = await reader.read();
    if (done || !value) break;
    if (total + value.length > cap) {
      chunks.push(value.slice(0, cap - total));
      total = cap;
      truncated = true;
      await reader.cancel().catch(() => undefined);
      break;
    }
    chunks.push(value);
    total += value.length;
  }
  const out = new Uint8Array(total);
  let off = 0;
  for (const c of chunks) {
    out.set(c, off);
    off += c.length;
  }
  return { bytes: out, truncated };
}

export function sniffCharset(contentType: string, bytes: Uint8Array): string {
  const fromHeader = /charset\s*=\s*["']?([\w.:-]+)/i.exec(contentType)?.[1];
  if (fromHeader) return fromHeader.toLowerCase();
  if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) return 'utf-8';
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return 'utf-16le';
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return 'utf-16be';
  let head = '';
  const n = Math.min(bytes.length, 4096);
  for (let i = 0; i < n; i++) head += String.fromCharCode(bytes[i] ?? 32);
  const meta = /<meta[^>]+charset\s*=\s*["']?([\w.:-]+)/i.exec(head)?.[1];
  return (meta ?? 'utf-8').toLowerCase();
}

function decodeBytes(bytes: Uint8Array, charset: string): string {
  try {
    return new TextDecoder(charset).decode(bytes);
  } catch {
    return new TextDecoder('utf-8').decode(bytes);
  }
}

const NAMED: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ensp: ' ', emsp: ' ', thinsp: ' ',
  ndash: '–', mdash: '—', hellip: '…', laquo: '«', raquo: '»', lsaquo: '‹', rsaquo: '›', lsquo: '‘', rsquo: '’',
  sbquo: '‚', ldquo: '“', rdquo: '”', bdquo: '„', bull: '•', middot: '·', copy: '©', reg: '®', trade: '™',
  euro: '€', pound: '£', yen: '¥', cent: '¢', deg: '°', times: '×', divide: '÷', plusmn: '±', minus: '−',
  frac12: '½', frac14: '¼', frac34: '¾', para: '¶', sect: '§', shy: '', iexcl: '¡', iquest: '¿', larr: '←',
  rarr: '→', uarr: '↑', darr: '↓', harr: '↔', zwnj: '‌', zwj: '‍', lrm: '', rlm: '', prime: '′',
  ccedil: 'ç', Ccedil: 'Ç', ouml: 'ö', Ouml: 'Ö', uuml: 'ü', Uuml: 'Ü', scedil: 'ş', Scedil: 'Ş', gbreve: 'ğ',
  Gbreve: 'Ğ', imath: 'ı', inodot: 'ı', Idot: 'İ', auml: 'ä', Auml: 'Ä', szlig: 'ß', eacute: 'é', Eacute: 'É',
  egrave: 'è', Egrave: 'È', ecirc: 'ê', Ecirc: 'Ê', euml: 'ë', agrave: 'à', Agrave: 'À', aacute: 'á',
  Aacute: 'Á', acirc: 'â', Acirc: 'Â', atilde: 'ã', Atilde: 'Ã', aring: 'å', Aring: 'Å', aelig: 'æ',
  AElig: 'Æ', ntilde: 'ñ', Ntilde: 'Ñ', oacute: 'ó', Oacute: 'Ó', ograve: 'ò', ocirc: 'ô', Ocirc: 'Ô',
  otilde: 'õ', oslash: 'ø', Oslash: 'Ø', iacute: 'í', Iacute: 'Í', igrave: 'ì', icirc: 'î', Icirc: 'Î',
  iuml: 'ï', uacute: 'ú', Uacute: 'Ú', ugrave: 'ù', ucirc: 'û', Ucirc: 'Û', yacute: 'ý', yuml: 'ÿ',
};

export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z][a-z0-9]*);?/gi, (m, ent: string) => {
    if (ent[0] === '#') {
      const cp = ent[1] === 'x' || ent[1] === 'X' ? parseInt(ent.slice(2), 16) : parseInt(ent.slice(1), 10);
      if (!Number.isFinite(cp) || cp <= 0 || cp > 0x10ffff || (cp >= 0xd800 && cp <= 0xdfff)) return '';
      return String.fromCodePoint(cp);
    }
    const v = NAMED[ent] ?? NAMED[ent.toLowerCase()];
    return v !== undefined && m.endsWith(';') ? v : v !== undefined && /^(amp|lt|gt|quot|nbsp|copy|reg)$/i.test(ent) ? v : m;
  });
}

const DROP = [
  'script', 'style', 'noscript', 'template', 'svg', 'math', 'iframe', 'object', 'canvas', 'head', 'nav', 'footer',
  'aside', 'form', 'button', 'select', 'dialog', 'video', 'audio', 'picture', 'map', 'textarea',
];

function visibleLength(h: string): number {
  return h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().length;
}

function sliceOuter(h: string, tag: string): string | null {
  const open = new RegExp(`<${tag}\\b[^>]*>`, 'i').exec(h);
  if (!open) return null;
  const close = h.toLowerCase().lastIndexOf(`</${tag}`);
  if (close <= open.index) return null;
  return h.slice(open.index + open[0].length, close);
}

function pickMainRegion(h: string): string {
  for (const tag of ['article', 'main']) {
    const part = sliceOuter(h, tag);
    if (part && visibleLength(part) >= 200) return part;
  }
  return /<body\b[^>]*>([\s\S]*)<\/body\s*>/i.exec(h)?.[1] ?? h;
}

/** Converts an HTML document to readable plain text (title + main content). */
export function htmlToText(html: string): { title: string; text: string; lang: string } {
  const lang = (/<html\b[^>]*\blang\s*=\s*["']?([a-zA-Z]{2,3})/i.exec(html)?.[1] ?? '').toLowerCase();
  const rawTitle =
    /<title\b[^>]*>([\s\S]*?)<\/title\s*>/i.exec(html)?.[1] ??
    /<meta[^>]+property=["']og:title["'][^>]*content=["']([^"']*)["']/i.exec(html)?.[1] ??
    '';
  const title = decodeEntities(rawTitle.replace(/<[^>]+>/g, ''))
    .replace(/\s+/g, ' ')
    .trim();

  let h = html.replace(/<!--[\s\S]*?-->/g, ' ').replace(/<!\[CDATA\[[\s\S]*?\]\]>/g, ' ');
  for (const tag of DROP) h = h.replace(new RegExp(`<${tag}\\b[^>]*>[\\s\\S]*?<\\/${tag}\\s*>`, 'gi'), ' ');
  // Elements hidden from readers (boolean `hidden` attribute or aria-hidden="true") with plain text inside.
  h = h.replace(/<[a-z][a-z0-9]*\b[^>]*?\s(?:hidden(?=[\s>=/])|aria-hidden\s*=\s*["']?true["']?)[^>]*>[^<]*<\/[a-z][a-z0-9]*\s*>/gi, ' ');

  let t = pickMainRegion(h)
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<h[1-6]\b[^>]*>/gi, '\n\n')
    .replace(/<\/h[1-6]\s*>/gi, '\n\n')
    .replace(/<li\b[^>]*>/gi, '\n• ')
    .replace(/<\/li\s*>/gi, '')
    .replace(/<\/(td|th)\s*>/gi, '\t')
    .replace(/<hr\b[^>]*>/gi, '\n\n')
    .replace(
      /<\/?(p|div|section|article|main|header|blockquote|pre|table|thead|tbody|tfoot|tr|ul|ol|dl|dd|dt|figure|figcaption|address|details|summary|center|caption)\b[^>]*>/gi,
      '\n',
    )
    .replace(/<[^>]+>/g, ' ');
  t = decodeEntities(t)
    .replace(/ /g, ' ')
    .split('\n')
    .map((l) => l.replace(/[ \t\f\v​]+/g, ' ').trim())
    .filter((l) => l !== '•')
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return { title, text: t, lang };
}

/** Cuts at the last paragraph / sentence boundary before max (never mid-word when avoidable). */
export function cutAtBoundary(text: string, max: number): string {
  if (text.length <= max) return text;
  const head = text.slice(0, max);
  const para = head.lastIndexOf('\n\n');
  if (para > max * 0.6) return head.slice(0, para).trim();
  const sentence = Math.max(head.lastIndexOf('. '), head.lastIndexOf('! '), head.lastIndexOf('? '), head.lastIndexOf('\n'));
  if (sentence > max * 0.6) return head.slice(0, sentence + 1).trim();
  const space = head.lastIndexOf(' ');
  return (space > max * 0.6 ? head.slice(0, space) : head).trim();
}

export interface ExtractResult {
  url: string;
  title: string;
  text: string;
  chars: number;
  truncated: boolean;
  lang: string;
}

export async function handleExtract(body: Record<string, unknown>): Promise<ExtractResult> {
  const raw = typeof body.url === 'string' ? body.url : '';
  const start = normalizeUrl(raw);
  const { url, res } = await fetchPage(start);
  const ct = (res.headers.get('Content-Type') ?? '').toLowerCase();
  const isHtml = /text\/html|application\/xhtml\+xml/.test(ct);
  const isPlain = /text\/plain/.test(ct) || ct === '';
  if (!isHtml && !isPlain) {
    await res.body?.cancel().catch(() => undefined);
    throw new ApiError(415, 'UNSUPPORTED_CONTENT');
  }
  const { bytes, truncated: cut } = await readCapped(res, MAX_HTML_BYTES);
  const decoded = decodeBytes(bytes, sniffCharset(ct, bytes));
  let title = '';
  let text: string;
  let lang = '';
  if (isHtml || /^\s*<(!doctype|html|head|body)\b/i.test(decoded)) ({ title, text, lang } = htmlToText(decoded));
  else text = decoded.replace(/\r\n?/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  if (text.replace(/[\s•]/g, '').length < 2) throw new ApiError(422, 'NO_TEXT_FOUND');
  const truncated = cut || text.length > EXTRACT_MAX_CHARS;
  text = cutAtBoundary(text, EXTRACT_MAX_CHARS);
  return { url: url.toString(), title, text, chars: text.length, truncated, lang };
}
