// Number and value formatting shared by the inspector, the data view and the tables.
import type { Row, Stat } from '../core/module';
import type { Lang, Place, Theme } from '../core/types';
import { text } from '../i18n';

export function format(value: Row[string], kind?: string, lang: Lang = 'ro'): string {
  if (value === null || value === undefined || value === '') return '-';
  if (kind === 'm') return `${Math.round(Number(value))} m`;
  if (kind === 'cm') return `${Math.round(Number(value))} cm`;
  if (kind === 'year') return String(value);
  if (typeof value === 'number') return value.toLocaleString(lang);
  return value;
}

export function statText(s: Stat, lang: Lang): string {
  if (s.value === null) return '-';
  return `${typeof s.value === 'number' ? s.value.toLocaleString(lang) : s.value}${s.unit ? (s.unit === '%' ? '%' : ` ${s.unit}`) : ''}`;
}

/** The line the live region reads (ui/Shell.tsx): on the globe the globe's own line, no place or theme; inside a place,
 *  summaryLine. */
export function viewSummary(home: boolean, place: Place, theme: Theme, layers: number, lang: Lang): string {
  return home ? text(lang, 'shell.summaryGlobe') : summaryLine(place, theme, layers, lang);
}

/** The map's accessible name: on the globe "Map: world" / "Hartă: glob", never the place kept behind it; inside a
 *  place, "Map: <place>". */
export function mapLabel(home: boolean, place: Place, lang: Lang): string {
  return home ? text(lang, 'shell.mapGlobe') : text(lang, 'shell.map', { name: place.name[lang] });
}

/** The view in one line for screen readers: the place, the theme and how many layers are on. */
export function summaryLine(place: Place, theme: Theme, layers: number, lang: Lang): string {
  return text(lang, 'shell.summary', { place: place.name[lang], theme: theme.name[lang], n: layers });
}
