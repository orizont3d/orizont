// The module's full list: its file next to the source, and its rows.
import type { ListViewSpec, OdModule, Row } from './module';
import type { Lang } from './types';

/** The list file next to the source's own file. */
export const fullListUrl = (sourceUrl: string, file: string) => sourceUrl.replace(/[^/]+$/, file);

/** The table's rows: one per item, its id the item's own or its position. */
export function fullListSpec(mod: OdModule, items: Record<string, string | number | boolean | null>[], lang: Lang): ListViewSpec | null {
  const fl = mod.fullList;
  if (!fl) return null;
  return { caption: fl.caption, columns: fl.columns, rows: items.map((it, i) => ({ id: String(it.id ?? i), ...fl.row(it, lang) }) as Row) };
}

