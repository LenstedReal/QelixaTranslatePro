export type LineStatus = 'idle' | 'skipped' | 'translating' | 'done' | 'error';

export interface DocLine {
  index: number;
  raw: string;
  translatable: boolean;
  kind: 'text' | 'blank' | 'timestamp' | 'cue' | 'header' | 'code' | 'markdown';
  prefix: string;
  source: string;
  translated: string;
  status: LineStatus;
  error?: string;
}

export const DOC_EXTENSIONS = ['.txt', '.md', '.srt', '.vtt'] as const;
export const MAX_DOC_BYTES = 1024 * 1024; // 1 MB
export const MAX_DOC_LINES = 3000;

const TIMESTAMP = /^(\d{1,2}:)?\d{2}:\d{2}[,.]\d{3}\s*-->\s*(\d{1,2}:)?\d{2}:\d{2}[,.]\d{3}.*$/;
const CUE_NUMBER = /^\d+$/;
const MD_PREFIX = /^(\s*(?:#{1,6}\s+|[-*+]\s+|\d+\.\s+|>\s+))(.*)$/;

export function isAllowedDocument(name: string): boolean {
  const lower = name.trim().toLowerCase();
  return DOC_EXTENSIONS.some((ext) => lower.endsWith(ext));
}

/** Splits TXT / MD / SRT / VTT into lines, keeping timestamps, cue numbers, code and markdown markers intact. */
export function parseDocument(content: string): DocLine[] {
  const lines = content.replace(/^﻿/, '').replace(/\r\n?/g, '\n').split('\n');
  const out: DocLine[] = [];
  let inCode = false;
  lines.forEach((raw, index) => {
    const t = raw.trim();
    const base = { index, raw, prefix: '', translated: raw };
    if (t.startsWith('```')) {
      inCode = !inCode;
      out.push({ ...base, translatable: false, kind: 'code', source: raw, status: 'skipped' });
      return;
    }
    if (inCode) {
      out.push({ ...base, translatable: false, kind: 'code', source: raw, status: 'skipped' });
      return;
    }
    if (!t) {
      out.push({ ...base, translatable: false, kind: 'blank', source: '', status: 'skipped' });
      return;
    }
    if (t.toUpperCase().startsWith('WEBVTT') || /^(NOTE|STYLE|REGION)\b/.test(t)) {
      out.push({ ...base, translatable: false, kind: 'header', source: raw, status: 'skipped' });
      return;
    }
    if (TIMESTAMP.test(t)) {
      out.push({ ...base, translatable: false, kind: 'timestamp', source: raw, status: 'skipped' });
      return;
    }
    if (CUE_NUMBER.test(t)) {
      out.push({ ...base, translatable: false, kind: 'cue', source: raw, status: 'skipped' });
      return;
    }
    const md = MD_PREFIX.exec(raw);
    if (md && (md[2] ?? '').trim()) {
      out.push({
        ...base,
        translatable: true,
        kind: 'markdown',
        prefix: md[1] ?? '',
        source: (md[2] ?? '').trim(),
        translated: '',
        status: 'idle',
      });
      return;
    }
    out.push({ ...base, translatable: true, kind: 'text', source: t, translated: '', status: 'idle' });
  });
  return out;
}

/** Rebuilds the document. Untranslated lines keep their original text. */
export function buildDocument(lines: readonly DocLine[], bilingual = false): string {
  const out: string[] = [];
  for (const l of lines) {
    if (!l.translatable) {
      out.push(l.raw);
      continue;
    }
    const value = l.translated.trim() ? l.translated : l.source;
    if (bilingual) {
      out.push(`${l.prefix}${l.source}`);
      out.push(`${l.prefix}${value}`);
    } else {
      out.push(`${l.prefix}${value}`);
    }
  }
  return out.join('\n');
}
