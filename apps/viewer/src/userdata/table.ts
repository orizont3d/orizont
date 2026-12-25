// The alternative list (WCAG): the layer as a table. Rows are the features' properties (text and numbers only), plus the
// row number; the first 5,000 rows are given to the table, the caption says the rest.
import type { Column, ListViewSpec, Row } from '../core/module';
import type { UserLayer } from './registry';

export const TABLE_ROWS = 5000;

export function tableSpec(l: UserLayer): ListViewSpec {
  const fields = l.parsed.fields.slice(0, 40);
  const cut = l.parsed.stats.kept > TABLE_ROWS;
  const columns: Column[] = [{ key: '_n', label: { en: '#', ro: '#' } }, ...fields.map((f) => ({ key: f.name, label: { en: f.name, ro: f.name } }))];
  const rows: Row[] = l.parsed.features.slice(0, TABLE_ROWS).map((f, i) => {
    const r: Row = { id: String(i + 1), _n: i + 1 };
    for (const f2 of fields) { const v = f.properties[f2.name]; r[f2.name === 'id' ? 'id' : f2.name] = f2.name === 'id' ? String(i + 1) : typeof v === 'boolean' ? String(v) : (v ?? null); }
    return r;
  });
  return { caption: { en: `${l.parsed.name}: ${l.parsed.stats.kept} features${cut ? ` (first ${TABLE_ROWS} shown)` : ''}`, ro: `${l.parsed.name}: ${l.parsed.stats.kept} obiecte${cut ? ` (primele ${TABLE_ROWS})` : ''}` }, columns, rows };
}
