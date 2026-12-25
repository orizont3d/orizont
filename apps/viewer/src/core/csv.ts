import type { ListViewSpec } from './module';

/** The table as CSV. A text cell that a spreadsheet would run as a formula (= + - @, tab, return at its start: an OSM
 *  name can be anything) gets a leading apostrophe; numbers stay numbers. */
export function toCsv(spec: ListViewSpec): string {
  const esc = (v: unknown) => {
    const text = String(v ?? '');
    const safe = typeof v === 'string' && /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
    return `"${safe.replace(/"/g, '""')}"`;
  };
  return [spec.columns.map((c) => esc(c.label.en)).join(','), ...spec.rows.map((r) => spec.columns.map((c) => esc(r[c.key])).join(','))].join('\n');
}
