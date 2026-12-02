export type GlossaryCategory = 'word' | 'phrase' | 'translation';

export interface GlossaryEntry {
  id: string;
  sourceTerm: string;
  targetTerm: string;
  sourceLang: string;
  targetLang: string;
  category: GlossaryCategory;
  note: string;
  createdAt: number;
  updatedAt: number;
}

export interface PlaceholderToken {
  placeholder: string;
  sourceTerm: string;
  targetTerm: string;
}

function escapeRegExp(v: string): string {
  return v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Replaces glossary terms with neutral placeholders (QXT0X, QXT1X…) before the text is
 * sent to M2M100. Longer terms first so they win over shorter overlapping ones.
 */
export function applyPlaceholders(
  text: string,
  entries: readonly GlossaryEntry[],
  sourceLang: string,
  targetLang: string,
): { masked: string; tokens: PlaceholderToken[] } {
  const matching = entries
    .filter(
      (e) =>
        e.sourceLang === sourceLang &&
        e.targetLang === targetLang &&
        e.sourceTerm.trim().length > 0 &&
        e.targetTerm.trim().length > 0,
    )
    .sort((a, b) => b.sourceTerm.length - a.sourceTerm.length);

  let masked = text;
  const tokens: PlaceholderToken[] = [];
  for (const e of matching) {
    const pattern = new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegExp(e.sourceTerm.trim())}(?![\\p{L}\\p{N}])`, 'giu');
    if (pattern.test(masked)) {
      const placeholder = `QXT${tokens.length}X`;
      masked = masked.replace(pattern, placeholder);
      tokens.push({ placeholder, sourceTerm: e.sourceTerm.trim(), targetTerm: e.targetTerm.trim() });
    }
  }
  return { masked, tokens };
}

/** Restores placeholders; integrityOk=false when the model dropped or altered one. */
export function restorePlaceholders(
  translated: string,
  tokens: readonly PlaceholderToken[],
): { text: string; integrityOk: boolean; missing: string[] } {
  let text = translated;
  const missing: string[] = [];
  for (const t of tokens) {
    const re = new RegExp(escapeRegExp(t.placeholder), 'gi');
    if (!re.test(text)) {
      missing.push(t.sourceTerm);
      continue;
    }
    text = text.replace(re, t.targetTerm);
  }
  return { text, integrityOk: missing.length === 0, missing };
}

function csvCell(v: string): string {
  const s = v.replace(/"/g, '""');
  return /[",\n\r]/.test(s) ? `"${s}"` : s;
}

export function glossaryToCsv(entries: readonly GlossaryEntry[]): string {
  const head = 'sourceTerm,targetTerm,sourceLang,targetLang,category,note';
  const rows = entries.map((e) =>
    [e.sourceTerm, e.targetTerm, e.sourceLang, e.targetLang, e.category, e.note].map(csvCell).join(','),
  );
  return [head, ...rows].join('\n');
}

/** RFC-4180 style parser: supports quoted cells with commas, quotes and line breaks. */
export function parseCsv(input: string): string[][] {
  const text = input.replace(/^﻿/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else quoted = false;
      } else cell += ch;
      continue;
    }
    if (ch === '"') quoted = true;
    else if (ch === ',' || ch === ';') {
      row.push(cell);
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else cell += ch;
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim().length > 0));
}

export function csvToGlossary(
  csv: string,
  defaults: { sourceLang: string; targetLang: string },
): Array<Omit<GlossaryEntry, 'id' | 'createdAt' | 'updatedAt'>> {
  const rows = parseCsv(csv);
  const start = rows[0]?.[0]?.trim().toLowerCase() === 'sourceterm' ? 1 : 0;
  const out: Array<Omit<GlossaryEntry, 'id' | 'createdAt' | 'updatedAt'>> = [];
  for (const r of rows.slice(start)) {
    const sourceTerm = (r[0] ?? '').trim();
    const targetTerm = (r[1] ?? '').trim();
    if (!sourceTerm || !targetTerm) continue;
    const cat = (r[4] ?? '').trim().toLowerCase();
    out.push({
      sourceTerm,
      targetTerm,
      sourceLang: ((r[2] ?? '').trim() || defaults.sourceLang).toLowerCase(),
      targetLang: ((r[3] ?? '').trim() || defaults.targetLang).toLowerCase(),
      category: cat === 'phrase' || cat === 'translation' ? cat : 'word',
      note: (r[5] ?? '').trim(),
    });
  }
  return out;
}
