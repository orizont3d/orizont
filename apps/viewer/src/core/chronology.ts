import type { Series } from '@orizont3d/data/manifest';
import type { Lang } from './types';

/** What the chronology reads of a place: its old views and its sheets, each with its years written. */
export interface Dated { id: string; year?: string; title?: Record<Lang, string> }
export interface DatedPlace { vedute?: Dated[]; historic?: Dated[]; /** A place source by its own id (a sheet's own year). */ sources?: Record<string, { year?: string; title?: Record<Lang, string>; short?: Record<Lang, string> }> }

export interface Span { id: string; label: Record<Lang, string>; from: number; to: number }
export const CHRONOLOGY_LAYER = 'chronology';

/** "1877-1914" -> [1877, 1914]; "1955" -> [1955, 1955]; "c. 1880-1910" -> [1880, 1910]; null when no year is written. */
export function yearsOf(text: string | undefined): [number, number] | null {
  const m = (text ?? '').match(/(\d{4})\s*(?:-|\u2013|to)?\s*(\d{4})?/);
  if (!m) return null;
  const a = Number(m[1]), b = m[2] ? Number(m[2]) : a;
  return [Math.min(a, b), Math.max(a, b)];
}

/** The spans of the ids given (vedute or historic entries of the place, in that order), then today. */
export function chronologySpans(place: DatedPlace, ids: string[], todayYear: number): Span[] {
  const out: Span[] = [];
  for (const id of ids) {
    // A source of the place by its own id too (a sheet's own year, 1955, not
    // the series' 1916-1959), before the vedute and the historic series.
    const src = place.sources?.[id];
    const v = place.vedute?.find((x) => x.id === id), h = place.historic?.find((x) => x.id === id);
    const years = yearsOf(src?.year ?? v?.year ?? h?.year);
    if (!years) continue;
    // A short label when the place gives one, with its years first.
    const short = src?.short ?? (h as { short?: Record<Lang, string> } | undefined)?.short ?? (v as { short?: Record<Lang, string> } | undefined)?.short;
    const title = short ?? src?.title ?? v?.title ?? h?.title ?? { ro: id, en: id };
    const span = years[0] === years[1] ? `${years[0]}` : `${years[0]}-${years[1]}`;
    out.push({ id, label: { ro: `${span} · ${title.ro}`, en: `${span} · ${title.en}` }, from: years[0], to: years[1] });
  }
  out.push({ id: 'today', label: { ro: `${todayYear} · Azi`, en: `${todayYear} · Today` }, from: todayYear, to: todayYear });
  return out;
}

/** The series the day's chart reads: `chronology.sheets`. */
export function chronologySeries(spans: Span[]): Series {
  return {
    id: 'sheets', kind: 'years', form: 'spans', unit: '', x: spans.map((s) => s.from), values: spans.map((s) => s.to - s.from), spans,
    label: { ro: 'Clujul, 1955 și azi', en: 'Cluj, 1955 and today' },
    note: { ro: 'anii din foi și din gravură; azi = data clipului', en: 'the years on the sheets and the engraving; today = the clip\'s date' },
  } as Series;
}

/** The span a step lights: by id, by a year inside it, or by its label; -1 = none lit (all equal). */
export function chronologyCursor(spans: Span[] | undefined, focus: string | undefined): number {
  if (!spans || !focus) return -1;
  const byId = spans.findIndex((s) => s.id === focus);
  if (byId >= 0) return byId;
  const y = yearsOf(focus);
  if (y) { const i = spans.findIndex((s) => s.from <= y[0] && y[1] <= s.to); if (i >= 0) return i; }
  return spans.findIndex((s) => s.label.en === focus || s.label.ro === focus || s.label.en.endsWith(` · ${focus}`) || s.label.ro.endsWith(` · ${focus}`));
}
