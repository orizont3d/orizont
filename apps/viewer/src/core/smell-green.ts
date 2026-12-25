// The data comes from pipeline/sources/smell_green.py through the manifest (`smell-green` entry) and the layer file;
// nothing here is typed by hand. What is measured and what is assumed. A wood is a record; that it smells, and that
// the wind carries it to a neighbourhood, is the assumption: the map says so in every label (`how`). No concentration,
// no distance a smell travels. Pure.
import type { Lang } from './types';

export type How = 'hypothesis' | 'nothing recorded' | 'observed' | 'mapped';

/** What each kind of object is, in the reader's language: the line the legend and the inspector carry. */
export const HOW_LABEL: Record<How, Record<Lang, string>> = {
  hypothesis: { en: 'hypothesis: a wood is mapped, its smell is assumed', ro: 'ipoteză: pădurea e cartată, mirosul ei e presupus' },
  'nothing recorded': { en: 'nothing recorded here (not the same as no smell)', ro: 'nimic înregistrat aici (nu înseamnă că nu miroase)' },
  observed: { en: 'observed by people (GBIF), its smell assumed', ro: 'observat de oameni (GBIF), mirosul presupus' },
  mapped: { en: 'mapped in OpenStreetMap', ro: 'cartat în OpenStreetMap' },
};

export interface DistrictHypothesis {
  name: string; wood: string | null; dist_m: number | null; bearing_deg: number | null; from_to: string | null;
  downwind_pct: number | null; ratio: number | null;
}

/** Wind-from-the-wood share, percent of the season's daytime hours, if the wind blew from every direction alike (45 / 360). */
export const UNIFORM_PCT = 12.5;

/** The radius of the proportional circle of a neighbourhood: its AREA follows the share (r = max(min, k * sqrt(share))), the
 *  minimum is only a floor to keep a small share visible and is never added to the value. The legend uses the same function. */
export function circleRadius(pct: number | null | undefined, k = 1.6, min = 2): number | null {
  if (pct == null || !Number.isFinite(pct) || pct < 0) return null;
  return Math.max(min, k * Math.sqrt(pct));
}

/** The reading of a neighbourhood's share against the uniform wind: more than a third above, a third below, or about as expected. */
export function favour(ratio: number | null | undefined): 'favoured' | 'neutral' | 'shielded' | null {
  if (ratio == null || !Number.isFinite(ratio)) return null;
  return ratio >= 4 / 3 ? 'favoured' : ratio <= 2 / 3 ? 'shielded' : 'neutral';
}

const WORDS: Record<string, Record<Lang, string>> = {
  N: { en: 'north', ro: 'nord' }, NE: { en: 'north-east', ro: 'nord-est' }, E: { en: 'east', ro: 'est' }, SE: { en: 'south-east', ro: 'sud-est' },
  S: { en: 'south', ro: 'sud' }, SW: { en: 'south-west', ro: 'sud-vest' }, W: { en: 'west', ro: 'vest' }, NW: { en: 'north-west', ro: 'nord-vest' },
};

/** The one line a neighbourhood's hypothesis reads as; null when it has no wood within the pipeline's limit (null over wrong: then nothing is said). */
export function districtLine(d: DistrictHypothesis, lang: Lang): string | null {
  if (d.wood == null || d.dist_m == null || d.downwind_pct == null || d.from_to == null) return null;
  const dir = WORDS[d.from_to]?.[lang] ?? d.from_to;
  const km = (d.dist_m / 1000).toFixed(1);
  return lang === 'ro'
    ? `${d.name}: cea mai apropiată pădure (${d.wood}) la ${km.replace('.', ',')} km spre ${dir}; vântul bate dinspre ea ${d.downwind_pct} % din orele de zi (vânt uniform: ${UNIFORM_PCT} %). Ipoteză, nu măsurătoare.`
    : `${d.name}: the nearest wood (${d.wood}) is ${km} km to the ${dir}; the wind blows from it ${d.downwind_pct}% of the daytime hours (an even wind: ${UNIFORM_PCT}%). A hypothesis, not a measurement.`;
}

/** The share of a list of points (lng, lat in a metric frame) that have no source within `radius` metres: the "nothing recorded" test the map labels with. */
export function isGap(x: number, y: number, sources: [number, number][], radius: number): boolean {
  const r2 = radius * radius;
  return !sources.some(([sx, sy]) => (sx - x) ** 2 + (sy - y) ** 2 <= r2);
}

/** The label of a gap, with the radius the pipeline used; never "no smell". */
export function gapLabel(radiusM: number | null | undefined, lang: Lang): string {
  const r = typeof radiusM === 'number' ? radiusM : null;
  return lang === 'ro'
    ? `Nimic înregistrat${r ? ` pe ${r} m în jur` : ''}: nicio sursă de miros și nicio pădure în date. Lipsa din date nu e lipsa mirosului.`
    : `Nothing recorded${r ? ` within ${r} m` : ''}: no smell source and no wood in the data. Absence in the data is not absence of smell.`;
}

/** The wind of the season in one line, from the manifest's stats: the sector it comes from most, its share and the hours behind it. Null when a figure is missing. */
export function windLine(stats: Record<string, unknown> | null | undefined, lang: Lang): string | null {
  const dom = stats?.dominant, pct = stats?.dominant_pct, hours = stats?.wind_hours, period = stats?.wind_period;
  if (typeof dom !== 'string' || typeof pct !== 'number' || typeof hours !== 'number') return null;
  const word = WORDS[dom]?.[lang] ?? dom;
  const per = typeof period === 'string' ? period.replace(' to ', lang === 'ro' ? ' - ' : ' to ') : '';
  return lang === 'ro'
    ? `Vântul real (reanaliza ERA5, ${per}): dinspre ${word} ${pct} % din ${hours} de ore de zi cu vânt.`
    : `The real wind (ERA5 reanalysis, ${per}): from the ${word} ${pct}% of ${hours} windy daytime hours.`;
}

/** The ranked neighbourhoods by their wind share, those with no wood left out (never a zero in their place). */
export function rankDistricts(ds: DistrictHypothesis[]): DistrictHypothesis[] {
  return ds.filter((d) => d.downwind_pct != null).sort((a, b) => (b.downwind_pct as number) - (a.downwind_pct as number));
}

// -- The second smell: the waste deposits at Pata Rat, the same method. ETHICS: the map speaks of the DEPOSIT, never of people or a
// settlement as a source of smell; people appear only as the most exposed (a neighborhood's estimated residents). ----

export interface WasteHypothesis { name: string; waste: string | null; waste_dist_m: number | null; waste_from_to: string | null; waste_downwind_pct: number | null; waste_ratio: number | null; residents: number | null }

/** Words that must not appear in the waste step, the module or its labels: they would make a community a source of smell or stigmatize it. */
export const WASTE_BANNED = /ghetto|ghetou|slum|shanty|favela|mahala|tigan|gypsy|\broma\b|\bromi\b|squatter|settlement|asezare|colonie|barac|poor people|saraci|marginal|dirty|murdar|stench|put[ae]re/i;

/** The line for a neighborhood and the deposit: the distance, the side and the share of daytime hours the wind blows from it. Null when no deposit lies in range. */
export function wasteLine(d: WasteHypothesis, lang: Lang): string | null {
  if (d.waste == null || d.waste_dist_m == null || d.waste_downwind_pct == null || d.waste_from_to == null) return null;
  const dir = WORDS[d.waste_from_to]?.[lang] ?? d.waste_from_to, km = (d.waste_dist_m / 1000).toFixed(1);
  return lang === 'ro'
    ? `${d.name}: depozitul e la ${km.replace('.', ',')} km spre ${dir}; vântul bate dinspre el ${d.waste_downwind_pct} % din orele de zi (vânt uniform: ${UNIFORM_PCT} %). Vântul e măsurat (reanaliză), mirosul e presupus.`
    : `${d.name}: the deposit is ${km} km to the ${dir}; the wind blows from it ${d.waste_downwind_pct}% of the daytime hours (an even wind: ${UNIFORM_PCT}%). The wind is measured (reanalysis), the smell is assumed.`;
}

/** Residents of the neighborhoods the wind favours, for the climax: the figure is an estimate (GHS-POP), a missing one is not zero (the count of such neighborhoods is said). */
export function exposedSentence(stats: Record<string, unknown> | null | undefined, lang: Lang, fmt: (n: number) => string = (n) => n.toLocaleString(lang === 'ro' ? 'ro-RO' : 'en-US')): string | null {
  const n = stats?.waste_favoured_n, res = stats?.waste_favoured_residents, miss = stats?.waste_favoured_without_figure;
  if (typeof n !== 'number' || typeof res !== 'number') return null;
  const gap = typeof miss === 'number' && miss > 0 ? (lang === 'ro' ? ` (${miss} fără cifră de locuitori)` : ` (${miss} without a residents figure)`) : '';
  return lang === 'ro'
    ? `Cei mai expuși: aproximativ ${fmt(res)} de locuitori (estimat) în cele ${n} cartiere unde vântul bate cel mai des dinspre depozit${gap}.`
    : `The most exposed: about ${fmt(res)} residents (estimated) in the ${n} neighborhoods where the wind most often blows from the deposit${gap}.`;
}
