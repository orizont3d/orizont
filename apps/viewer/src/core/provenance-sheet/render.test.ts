// The sheet as Markdown: a cell's own `|` and `\` never break the table.
import { describe, expect, it } from 'vitest';
import { toMarkdown } from './render';
import type { SheetRow, SourceSheet } from './types';

const row = (source: string, attribution: string) => ({ layerNames: ['Trees'], source, tier: 'A', licence: { spdx: 'CC-BY-4.0', written: null }, year: 2026, certaintyLabel: 'measured', attribution }) as unknown as SheetRow;
const sheet = (rows: SheetRow[]) => ({ lang: 'en', rows, creditLine: '', warnings: [], skipped: [] }) as unknown as SourceSheet;
const line = (md: string) => md.split('\n').find((l) => l.startsWith('| Trees'))!;

describe('the Markdown sheet', () => {
  it('escapes the pipe and the backslash inside a cell, and keeps a cell on one line', () => {
    expect(line(toMarkdown(sheet([row('City | open data', 'a\nb')])))).toBe('| Trees | City \\| open data | A | CC-BY-4.0 | 2026 | measured | a b |');
    expect(line(toMarkdown(sheet([row('C:\\data\\', 'end\\')])))).toBe('| Trees | C:\\\\data\\\\ | A | CC-BY-4.0 | 2026 | measured | end\\\\ |');
  });
});
