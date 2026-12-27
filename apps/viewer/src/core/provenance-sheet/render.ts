// The sheet as text: Markdown (README / report), CSV (a spreadsheet), JSON (the project file's report), SOURCES.txt.
import type { SheetRow, SourceSheet } from './types';

// A backslash is escaped too, or a cell ending in one would escape the column's `|`.
const mdCell = (s: string | number | null) => String(s ?? '').replace(/[\\|]/g, '\\$&').replace(/\r?\n/g, ' ');
const licenceOf = (r: SheetRow) => r.licence.spdx ?? r.licence.written ?? '';

const HEAD = {
  en: ['Layers', 'Source', 'Tier', 'License', 'Year', 'Certainty', 'Credit text'],
  ro: ['Straturi', 'Sursă', 'Nivel', 'Licență', 'An', 'Certitudine', 'Text de atribuire'],
};
const cells = (r: SheetRow): (string | number | null)[] => [r.layerNames.join(', '), r.source, r.tier ?? '', licenceOf(r), r.year, r.certaintyLabel, r.attribution];

export function toMarkdown(s: SourceSheet): string {
  const ro = s.lang === 'ro';
  const h = HEAD[s.lang];
  const out = [`# ${ro ? 'Sursele proiectului' : 'Project sources'}`, ''];
  if (s.creditLine) out.push(s.creditLine, '');
  out.push(`| ${h.join(' | ')} |`, `|${h.map(() => ' --- ').join('|')}|`);
  for (const r of s.rows) out.push(`| ${cells(r).map(mdCell).join(' | ')} |`);
  if (!s.rows.length) out.push(`| ${ro ? 'Niciun strat cu sursă' : 'No layers with a source'} |${h.slice(1).map(() => ' ').join('|')}|`);
  const real = s.warnings.filter((w) => w.severity !== 'info');
  const info = s.warnings.filter((w) => w.severity === 'info');
  const list = (title: string, ws: typeof real) => { if (ws.length) out.push('', `## ${title}`, '', ...ws.map((w) => `- [${w.severity}] ${w.message}`)); };
  list(ro ? 'Avertismente' : 'Warnings', real);
  list(ro ? 'De știut' : 'For the record', info);
  if (s.skipped.length) out.push('', `## ${ro ? 'Lăsate pe dinafară' : 'Left out'}`, '', ...s.skipped.map((k) => `- ${k.name}: ${k.reason}`));
  return out.join('\n') + '\n';
}

/** RFC 4180, CRLF; a cell that starts like a formula gets a leading apostrophe so a spreadsheet does not run it. */
const csvCell = (v: string | number | boolean | null): string => {
  let t = v === null ? '' : String(v);
  if (/^[=+\-@\t\r]/.test(t) && typeof v === 'string') t = `'${t}`;
  return /[",\r\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
};
export function toCsv(s: SourceSheet, bom = false): string {
  const head = ['layers', 'source', 'tier', 'effective_tier', 'license_spdx', 'license_written', 'year', 'certainty', 'attribution', 'non_commercial', 'commercial_ok', 'studio_v0_commercial_ok', 'url'];
  const rows = s.rows.map((r) => [r.layerNames.join('; '), r.source, r.tier, r.effectiveTier, r.licence.spdx, r.licence.written, r.year, r.certaintyLabel, r.attribution, r.nonCommercial, r.commercialOk, r.studioV0CommercialOk, r.url]);
  return (bom ? '﻿' : '') + [head, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

export const toJson = (s: SourceSheet): string => JSON.stringify(s, null, 2) + '\n';

/** SOURCES.txt: the credit line, the full list, the warnings that matter; plain text for a folder next to an export. */
export function toSourcesTxt(s: SourceSheet): string {
  const ro = s.lang === 'ro';
  const out = [ro ? 'Sursele datelor din acest proiect' : 'Sources of the data in this project', ''];
  if (s.creditLine) out.push(s.creditLine, '');
  out.push(...s.fullList.map((l) => `- ${l}`));
  if (!s.fullList.length) out.push(ro ? '(niciun strat cu sursă)' : '(no layers with a source)');
  const notices = s.rows.map((r) => r.notice).filter((n): n is string => !!n);
  if (notices.length) out.push('', ...notices);
  return out.join('\n') + '\n';
}
