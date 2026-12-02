/** Pure text helpers shared by read-aloud, web-page translation and camera OCR. */

export interface Chunk {
  /** Text to process (never starts or ends with whitespace). */
  text: string;
  /** Whitespace that followed this chunk in the original ("" for the last one). */
  sep: string;
}

const SENTENCE_SPLIT = /((?<=[.!?…。！？؟।])\s+)/;

/** Splits a run of text without line breaks into ≤ max pieces: sentences, then words, then hard cuts. */
function splitLong(unit: string, max: number): Chunk[] {
  const out: Chunk[] = [];
  const tokens = unit.split(SENTENCE_SPLIT);
  for (let i = 0; i < tokens.length; i += 2) {
    const sentence = tokens[i] ?? '';
    const ws = tokens[i + 1] ?? '';
    if (!sentence) continue;
    if (sentence.length <= max) {
      out.push({ text: sentence, sep: ws });
      continue;
    }
    const words = sentence.split(/(\s+)/);
    let buf = '';
    for (let w = 0; w < words.length; w += 2) {
      const word = words[w] ?? '';
      const gap = words[w + 1] ?? '';
      if (word.length > max) {
        if (buf) out.push({ text: buf.trimEnd(), sep: buf.slice(buf.trimEnd().length) || ' ' });
        buf = '';
        const cps = Array.from(word);
        for (let j = 0; j < cps.length; j += max) out.push({ text: cps.slice(j, j + max).join(''), sep: '' });
        const last = out[out.length - 1];
        if (last) last.sep = gap;
        continue;
      }
      if (buf && buf.length + word.length > max) {
        out.push({ text: buf.trimEnd(), sep: buf.slice(buf.trimEnd().length) });
        buf = '';
      }
      buf += word + gap;
    }
    if (buf) out.push({ text: buf.trimEnd(), sep: buf.slice(buf.trimEnd().length) });
    const last = out[out.length - 1];
    if (last) last.sep = last.sep + ws;
  }
  return out;
}

/**
 * Splits text into chunks of at most `max` characters, preferring paragraph, then line,
 * then sentence boundaries. `chunks.map(c => c.text + c.sep).join('')` rebuilds the trimmed input.
 */
export function chunkText(input: string, max: number): Chunk[] {
  const body = input.replace(/\r\n?/g, '\n').trim();
  if (!body) return [];
  // 1) units no longer than max, each with the separator that followed it
  const units: Chunk[] = [];
  const lines = body.split(/(\n+)/);
  for (let i = 0; i < lines.length; i += 2) {
    const line = lines[i] ?? '';
    const sep = lines[i + 1] ?? '';
    const core = line.trim();
    const lead = line.slice(0, line.length - line.trimStart().length);
    const trail = line.slice(line.trimEnd().length);
    if (!core) {
      const prev = units[units.length - 1];
      if (prev) prev.sep += line + sep;
      continue;
    }
    const prev = units[units.length - 1];
    if (lead && prev) prev.sep += lead;
    const parts = core.length <= max ? [{ text: core, sep: '' }] : splitLong(core, max);
    const last = parts[parts.length - 1];
    if (last) last.sep += trail + sep;
    units.push(...parts);
  }
  // 2) greedy packing: join neighbouring units while they fit
  const out: Chunk[] = [];
  for (const u of units) {
    const cur = out[out.length - 1];
    if (cur && cur.text.length + cur.sep.length + u.text.length <= max) {
      cur.text = cur.text + cur.sep + u.text;
      cur.sep = u.sep;
    } else out.push({ ...u });
  }
  const last = out[out.length - 1];
  if (last) last.sep = '';
  return out;
}

const SENTENCE_END = /[.!?…:;。！？؟।]["'”’»)\]]*$/;
const CJK = /[぀-ヿ㐀-鿿가-힯]/;

/**
 * Turns OCR output (blocks or lines) into translation-friendly text: lines that continue a
 * sentence are joined (so the translator sees whole sentences), hyphenated breaks are repaired,
 * extra spaces and empty lines are removed.
 */
export function cleanOcrText(blocks: readonly string[]): string {
  const lines = blocks
    .join('\n')
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((l) => l.replace(/[ \t ]+/g, ' ').trim());
  const out: string[] = [];
  for (const line of lines) {
    const prev = out[out.length - 1];
    if (!line) {
      if (prev !== undefined && prev !== '') out.push('');
      continue;
    }
    if (prev) {
      const startsLower = /^\p{Ll}/u.test(line);
      if (/\p{L}-$/u.test(prev) && startsLower) {
        out[out.length - 1] = prev.slice(0, -1) + line;
        continue;
      }
      const bullet = /^([-•*–]|\d+[.)])\s/.test(line);
      if (!SENTENCE_END.test(prev) && startsLower && !bullet) {
        const glue = CJK.test(prev.slice(-1)) && CJK.test(line[0] ?? '') ? '' : ' ';
        out[out.length - 1] = prev + glue + line;
        continue;
      }
    }
    out.push(line);
  }
  while (out[out.length - 1] === '') out.pop();
  return out.join('\n').trim();
}

/** Small, fast 32-bit FNV-1a hash (hex) — used for cache file names, not for security. */
export function hash32(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

/** True when the string looks like a web address the user wants to open. */
export function looksLikeUrl(s: string): boolean {
  const v = s.trim();
  if (!v || /\s/.test(v) || v.length > 2048) return false;
  return /^https?:\/\/[^\s/]+\.[^\s]+/i.test(v) || /^(www\.)?[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}(\/\S*)?$/i.test(v);
}
