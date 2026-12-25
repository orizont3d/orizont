// It generalizes describeAccessView (core/access-describe.ts) from the access map to every module with `stats` and
// `listView`, in the same grammar, one sentence per slot:
//   1. WHAT IS SHOWN, WHERE: the place and the layer's title (+ the other layers on, in one short sentence at the end);
//   2. THE MAIN NUMBER: the first numbers of the module's own `stats` for the rows in view, + the whole place from the manifest;
//   3. WHAT IS NOT KNOWN: a number the module could not give (null), a field missing on the rows in view (counted), else the
//      first sentence of the module's own `limits`.
// THE RULES: only numbers the module or the manifest give, never typed here; a missing number is said as missing, never as 0
// (null over wrong); while nothing is counted but the place has the data, no count is said at all (core/view-count.ts); American
// English, Romanian with diacritics (the modules' own Romanian labels are written without them); no long dashes.
// Off by default: `?f=descrie` (core/describe-view.ts describeOn) turns it on for one session.
import type { Lang, Place } from './types';
import type { Column, OdModule, Row, Stat } from './module';
import type { LayerManifest } from '@orizont3d/data/manifest';
import { int } from './access-describe';
import { guardStats, unreadView } from './view-count';

export const DESCRIBE_FLAG = 'descrie';

/** True when the query string carries `f=descrie` (alone, repeated or in a comma list, as `?f=acces,descrie`). */
export function describeOn(search: string): boolean {
  return new URLSearchParams(search).getAll('f').flatMap((v) => v.split(',')).map((v) => v.trim()).includes(DESCRIBE_FLAG);
}

/** Modules whose `story` already IS the study's grammar (describeAccessView): their sentences are used as they are. */
export const STORY_IS_DESCRIPTION = new Set(['acces-inregistrat', 'acces-locuri']);

/** A description longer than this drops its optional parts (the limits, then the other layers, then the second number): a long
 *  description is worse than none (the study's risk list). */
export const MAX_CHARS = 420;

export type DescribedModule = Pick<OdModule, 'id' | 'title' | 'stats' | 'listView' | 'story' | 'limits' | 'headline' | 'counted'>;

export interface DescribeInput {
  mod: DescribedModule;
  /** The module's rows in view (App's `rows[mod.id]`). */
  rows: Row[];
  place: Place;
  lang: Lang;
  /** The manifest entry of the module's first source; null or absent when the place has none. */
  total?: LayerManifest | null;
  variant?: string;
  /** The titles of the other layers on, in the language asked. */
  others?: string[];
}

const ok = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);

/** A number as the module gave it, with the language's separators: 3,919.5 / 3.919,5; at most two decimals, never invented ones. */
export function num(n: number, lang: Lang): string {
  const r = Math.round(n * 100) / 100;
  const whole = Math.trunc(r), frac = Math.abs(r - whole);
  const fracTxt = frac ? (Math.round(frac * 100) / 100).toFixed(2).slice(2).replace(/0+$/, '') : '';
  const sign = r < 0 && whole === 0 ? '-' : '';
  return `${sign}${int(whole, lang)}${fracTxt ? (lang === 'ro' ? ',' : '.') + fracTxt : ''}`;
}

/** A stat's value with its unit ("35%" / "35 %", "12.5 m"); null when the value is missing or not a finite number. */
export function statValue(s: Stat, lang: Lang): string | null {
  if (s.value === null || s.value === undefined) return null;
  if (typeof s.value === 'string') return s.value.trim() ? `${s.value}${s.unit ? ` ${s.unit}` : ''}` : null;
  if (!ok(s.value)) return null;
  // A year is a year, not a quantity: 1890, never "1,890".
  if (!s.unit && Number.isInteger(s.value) && s.value >= 1000 && s.value < 3000 && /\byear\b/i.test(s.label.en)) return String(s.value);
  const v = num(s.value, lang);
  if (!s.unit) return v;
  return s.unit === '%' ? (lang === 'ro' ? `${v} %` : `${v}%`) : `${v} ${s.unit}`;
}

/** A label inside a sentence: its first letter lowered unless it starts an acronym ("OSM tags" stays, "Trees in view" -> "trees in view"). */
export const inner = (label: string) => (/^\p{Lu}\p{Ll}/u.test(label) ? label[0].toLowerCase() + label.slice(1) : label);
const upper = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const firstSentence = (t: string) => { const m = t.trim().match(/^.*?[.!?](?=\s|$)/s); return (m ? m[0] : t.trim()); };

const T = {
  en: {
    where: (area: string, title: string) => `${area}, in view: the layer ${title}.`,
    nothing: 'Nothing from this layer is counted in this view.',
    unread: 'Its numbers for this view are not known yet: the data is still loading, or the view is too far out to draw it.',
    city: { oras: 'in the whole city', comuna: 'in the whole commune', zona: 'in the whole area', tara: 'in the whole country' },
    unknownStats: (labels: string) => `Not known for this view: ${labels}.`,
    missing: (label: string, k: string, n: string, only: boolean) => only ? `${upper(label)} is not recorded for the only one in view.` : `${upper(label)} is not recorded for ${k} of ${n} in view.`,
    others: (list: string) => `Also on the map: ${list}.`,
    and: ' and ',
  },
  ro: {
    where: (area: string, title: string) => `${area}, în vedere: stratul ${title}.`,
    nothing: 'Nimic din acest strat nu e numărat în această vedere.',
    unread: 'Cifrele lui pentru această vedere nu se știu încă: datele se încarcă sau vederea e prea departe ca să fie desenate.',
    city: { oras: 'în tot orașul', comuna: 'în toată comuna', zona: 'în toată zona', tara: 'în toată țara' },
    unknownStats: (labels: string) => `Nu se știe pentru această vedere: ${labels}.`,
    missing: (label: string, k: string, n: string, only: boolean) => only ? `Lipsește „${label}” la singurul din vedere.` : `Lipsește „${label}” la ${k} din ${n} în vedere.`,
    others: (list: string) => `Tot pe hartă: ${list}.`,
    and: ' și ',
  },
} as const;

const list = (items: string[], lang: Lang) => (items.length <= 1 ? items.join('') : `${items.slice(0, -1).join(', ')}${T[lang].and}${items[items.length - 1]}`);

/** The column of the list view the rows in view miss most often (a key the rows carry, the label the list gives it). */
export function mostMissing(rows: Row[], columns: Column[]): { label: Column['label']; missing: number } | null {
  if (!rows.length) return null;
  let best: { label: Column['label']; missing: number } | null = null;
  for (const c of columns) {
    if (c.key === 'id' || c.key === 'label' || !rows.some((r) => c.key in r)) continue;
    const missing = rows.filter((r) => r[c.key] === null || r[c.key] === undefined || r[c.key] === '' || (typeof r[c.key] === 'number' && !Number.isFinite(r[c.key] as number))).length;
    if (missing > 0 && (!best || missing > best.missing)) best = { label: c.label, missing };
  }
  return best;
}

/** Two or three sentences (four with the other layers on): what the map shows, the main number, what is not known. Null when there
 *  is no module to describe. */
export function describeView(input: DescribeInput): string | null {
  const { mod, rows, place, lang, total, variant, others = [] } = input;
  if (!mod) return null;
  const t = T[lang];
  const area = place.name[lang];
  const city = t.city[place.type] ?? t.city.zona;
  const head = t.where(area, mod.title[lang]);
  const tail = others.length ? t.others(list(others, lang)) : '';

  // Nothing counted while the place has the data: say so, and no number at all (a 0 would be false).
  const unread = unreadView(rows.length, total?.count);
  if (unread) return join([head, t.unread, tail]);

  // Nothing in view: no stats are read (a module's share of nothing comes back as 0%, which says nothing true).
  if (!rows.length) return join([head, t.nothing, tail]);

  // The access modules: their story is the grammar itself.
  if (STORY_IS_DESCRIPTION.has(mod.id)) {
    const said = mod.story(guardStats(mod.stats(rows, variant), false), place, lang, variant);
    return join([said, tail]);
  }

  const stats = mod.stats(rows, variant);
  const known = stats.map((s) => ({ s, v: statValue(s, lang) })).filter((x) => x.v !== null);
  const unknown = stats.filter((s) => statValue(s, lang) === null).map((s) => inner(s.label[lang]));

  const cityStat = total && mod.headline ? mod.headline(total) : null;
  const cityTxt = cityStat ? (statValue(cityStat, lang) ? `${inner(cityStat.label[lang])} ${city}: ${statValue(cityStat, lang)}` : null)
    : total && mod.counted !== false && ok(total.count) && total.count > 0 ? `${city}: ${int(total.count, lang)}` : null;

  const numbers = (k: number) => {
    const parts = known.slice(0, k).map((x, i) => `${i === 0 ? upper(x.s.label[lang]) : inner(x.s.label[lang])}: ${x.v}`);
    if (cityTxt) parts.push(parts.length ? cityTxt : upper(cityTxt));
    return parts.length ? `${parts.join('; ')}.` : '';
  };

  // 3. What is not known: a number the module could not give, else the field the rows in view miss most, else the limits.
  const gaps: string[] = [];
  if (unknown.length) gaps.push(t.unknownStats(list(unknown, lang)));
  else {
    const spec = mod.listView(rows, lang);
    const miss = mostMissing(rows, spec.columns);
    if (miss) gaps.push(t.missing(inner(miss.label[lang]), int(miss.missing, lang), int(rows.length, lang), rows.length === 1));
  }
  const limits = !gaps.length && mod.limits?.[lang] ? firstSentence(mod.limits[lang]) : '';

  // The length cap: drop the optional parts in order until it fits.
  const tries: string[][] = [
    [head, numbers(2), ...gaps, limits, tail],
    [head, numbers(2), ...gaps, tail],
    [head, numbers(2), ...gaps],
    [head, numbers(1), ...gaps],
  ];
  for (const parts of tries) { const s = join(parts); if (s.length <= MAX_CHARS) return s; }
  return join(tries[tries.length - 1]);
}

const join = (parts: string[]) => parts.map((p) => p.trim()).filter(Boolean).join(' ');

/** The description of the map as it is now: the inspected module (the panel's), with the other layers on named after it. */
export function describeMap(active: DescribedModule[], main: DescribedModule | undefined, rows: Record<string, Row[]>, place: Place, lang: Lang,
  manifest: Record<string, LayerManifest | undefined> | null, firstSource: (m: DescribedModule) => string | undefined, variant?: Record<string, string | undefined>): string | null {
  if (!main) return null;
  const src = firstSource(main);
  return describeView({ mod: main, rows: rows[main.id] ?? [], place, lang, total: src ? manifest?.[src] ?? null : null, variant: variant?.[main.id],
    others: active.filter((m) => m.id !== main.id).map((m) => m.title[lang]) });
}

/** The live region's timing: a description is said once the view has rested `ms`, and never twice the same text in a row (a polite
 *  region that repeats itself on every tile is noise). Timers are passed in so the rule can be tested. */
export function createAnnouncer(ms: number, say: (text: string) => void, timers: { set: typeof setTimeout; clear: typeof clearTimeout } = { set: setTimeout, clear: clearTimeout }) {
  let pending: ReturnType<typeof setTimeout> | null = null;
  let last: string | null = null;
  return {
    push(text: string | null) {
      if (pending) timers.clear(pending);
      pending = null;
      if (!text) return;
      pending = timers.set(() => { pending = null; if (text !== last) { last = text; say(text); } }, ms);
    },
    cancel() { if (pending) timers.clear(pending); pending = null; },
  };
}
