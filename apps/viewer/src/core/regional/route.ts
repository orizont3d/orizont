// The regional analysis page's link: every choice lives in the URL, so a view is sent as a link and comes back the
// same.?regional=1 the page &lvl=county uat | county | nuts2 | nuts1 | fua (default county; fua only in the public
// profile, tier B) &ind=a,b 1 to 4 indicator ids, the first is the one on the map &y=2021 the year; every unit shows
// that year or "no data for that year" &u=RO113,RO121 the units the reader picked (empty = all of the level); &gn= the
// name of that group &f=type:comuna a filter on the UAT level: type, size, deg (DEGURBA class), county (NUTS 3 code)
// &tab=map table (default, always first), map, strip, multiples, scatter, change, report &x=54975 the unit in focus
// (its place against the group's median, its label on the strip) &pending=1 also show the indicators whose source is
// "A?" (treated B), marked as a preview, never compared &l=en language
import { LEVELS, type Level, type RegionalCatalog, type RegionalIndicator } from './aggregate';
import { PROFILE, type Profile } from '../profile';

export interface RegionalState {
  level: Level; ind: string[]; year: number | null; units: string[]; groupName: string | null;
  filter: { key: 'type' | 'size' | 'deg' | 'county'; value: string } | null; tab: Tab; focus: string | null; pending: boolean; lang: 'ro' | 'en';
}

export const MAX_INDICATORS = 4;
export const TABS = ['table', 'map', 'strip', 'multiples', 'scatter', 'change', 'report'] as const;
export type Tab = typeof TABS[number];
const CODE = /^(RO[0-9A-Z]{1,4}|[0-9]{1,6})$/;

export function levelsFor(profile: Profile): Level[] {
  return profile === 'commercial' ? LEVELS.filter((l) => l !== 'fua') : LEVELS;
}

export function isRegionalRoute(search: string): boolean {
  return new URLSearchParams(search).get('regional') === '1';
}

export function readRegional(search: string, profile: Profile = PROFILE): RegionalState {
  const q = new URLSearchParams(search);
  const lvl = q.get('lvl') as Level;
  const y = Number(q.get('y'));
  const f = (q.get('f') ?? '').split(':');
  const fk = f[0] as 'type' | 'size' | 'deg' | 'county';
  return {
    level: levelsFor(profile).includes(lvl) ? lvl : 'county',
    ind: (q.get('ind') ?? '').split(',').map((s) => s.trim()).filter((s) => /^[a-z0-9_.]+$/.test(s)).slice(0, MAX_INDICATORS),
    year: Number.isInteger(y) && y > 1900 ? y : null,
    units: (q.get('u') ?? '').split(',').map((s) => s.trim()).filter((s) => CODE.test(s)),
    groupName: q.get('gn')?.slice(0, 60) || null,
    filter: ['type', 'size', 'deg', 'county'].includes(fk) && f[1] ? { key: fk, value: f.slice(1).join(':').slice(0, 60) } : null,
    tab: (TABS as readonly string[]).includes(q.get('tab') ?? '') ? q.get('tab') as Tab : 'table',
    focus: CODE.test(q.get('x') ?? '') ? q.get('x') : null,
    pending: q.get('pending') === '1',
    lang: q.get('l') === 'en' ? 'en' : 'ro',
  };
}

export function writeRegional(s: RegionalState): string {
  const q = new URLSearchParams();
  q.set('regional', '1');
  q.set('lvl', s.level);
  if (s.ind.length) q.set('ind', s.ind.join(','));
  if (s.year !== null) q.set('y', String(s.year));
  if (s.units.length) q.set('u', s.units.join(','));
  if (s.groupName) q.set('gn', s.groupName);
  if (s.filter) q.set('f', `${s.filter.key}:${s.filter.value}`);
  if (s.tab !== 'table') q.set('tab', s.tab);
  if (s.focus) q.set('x', s.focus);
  if (s.pending) q.set('pending', '1');
  if (s.lang === 'en') q.set('l', 'en');
  return `?${q.toString().replace(/%2C/g, ',').replace(/%3A/g, ':')}`;
}

export function usable(i: RegionalIndicator, level: Level, pending: boolean): boolean {
  return i.levels.includes(level) && (i.compare || (pending && i.tier_note !== null && i.tier === 'B'));
}

/** The years the level offers (an indicator with no year, as the area, fits every year). */
export function yearsOf(cat: RegionalCatalog, level: Level, pending: boolean): number[] {
  return [...new Set(cat.indicators.filter((i) => usable(i, level, pending) && i.year !== null).map((i) => i.year as number))].sort((a, b) => a - b);
}

/** The indicator fits the chosen year: its own year, or no year (time-invariant within fixed boundaries). A period
 *  (2011-2021) belongs to its end year. */
export const fitsYear = (i: RegionalIndicator, year: number | null) => year === null || i.year === null || i.year === year;

/** The state made consistent with the catalog: unknown or unusable indicators dropped, the year defaulted to the most
 *  recent year offered, and a first indicator chosen when none is left (one that can go on the map, if any). */
export function settle(s: RegionalState, cat: RegionalCatalog): RegionalState {
  const years = yearsOf(cat, s.level, s.pending);
  const by = new Map(cat.indicators.map((i) => [i.id, i]));
  // no year in the link: the year of the first indicator asked for, else the most recent year offered
  const asked = s.ind.map((id) => by.get(id)).find((i) => i && usable(i, s.level, s.pending) && i.year !== null);
  const year = s.year !== null && years.includes(s.year) ? s.year : asked ? (asked.year as number) : years.length ? years[years.length - 1] : null;
  let ind = s.ind.filter((id) => { const i = by.get(id); return !!i && usable(i, s.level, s.pending) && fitsYear(i, year); });
  if (!ind.length) {
    const ok = cat.indicators.filter((i) => usable(i, s.level, s.pending) && fitsYear(i, year));
    const first = ok.find((i) => i.map) ?? ok[0];
    ind = first ? [first.id] : [];
  }
  return { ...s, year, ind, filter: s.level === 'uat' ? s.filter : null };
}

// ---------------------------------------------------------------- the links with the city profile
/** The city profile ("Orasul, pe scurt" / "The city at a glance") of a place, from a row of the regional page. */
export function profileHref(place: string, lang: 'ro' | 'en'): string {
  return `?f=profil&profil=${encodeURIComponent(place)}${lang === 'en' ? '&l=en' : ''}`;
}

/** From the profile to the regional page: the city among the units of its county (filter on the county, the city in
 *  focus), or its county among the counties. Only the gate's defaults: no `pending`, the reader adds it. */
export function regionalHref(unit: { siruta: string; nuts3?: string | null }, scope: 'county-uats' | 'counties', lang: 'ro' | 'en'): string | null {
  const l = lang === 'en' ? '&l=en' : '';
  if (scope === 'counties') return unit.nuts3 && CODE.test(unit.nuts3) ? `?regional=1&lvl=county&x=${unit.nuts3}${l}` : null;
  if (!CODE.test(unit.siruta)) return null;
  return `?regional=1&lvl=uat${unit.nuts3 && CODE.test(unit.nuts3) ? `&f=county:${unit.nuts3}` : ''}&x=${unit.siruta}${l}`;
}
