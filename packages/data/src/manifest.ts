// manifest.json of a place (written by the pipeline): exact city-wide counts and completeness per layer.
import { stripMarks } from './text-marks';
import { useEffect, useState } from 'react';
import { dataUrl, registerDataPaths } from './data';
import { verifyOn, verifyPlace } from './data-integrity';
import { getData } from './get-data';
import type { Lang } from '@orizont3d/core/lang';

/** A small real series next to a layer: hours of the day, years or categories. */
export interface Series { id: string; /** A 'categories' series drawn as ONE 100 % bar, its segments in `barColors`, labelled on the segments. */ whole?: boolean; /** An 'hours' series drawn as stacked areas, bottom first, each in its color and labelled on itself; `x` the clock hours. */ layers?: { values: (number | null)[]; color: string; label: Record<Lang, string> }[]; /** 'ordered' and 'diverging' (forms 1-2 of the chart study): every unit sorted, the second from zero both ways; 'slope': two moments per unit (`from` the first). */ kind: 'hours' | 'years' | 'categories' | 'ordered' | 'diverging' | 'slope' | 'profile' | 'race'; /** A 'profile' whose x are hours of the day: the axis and the readings as clock times. */ clock?: boolean; /** The unit kept in the race and drawn in the accent, by name. */ focus?: string; from?: (number | null)[]; moments?: [string, string]; /** The unit shown in the accent (the place in view, a step's focus). */ current?: number; /** M1b: 'dots' (a magnitude dot plot: the agencies' values in bands, a whisker for a range, a hollow dot for a value only reported in the press), 'traveltime' (P and S curves, distance on x, time on y, a pair of marks per city) and 'radialTime' (a circle of time, one dot per event). */ /** Forms 4-8 of the chart study, drawn from the same data: hours on a clock, the share 'at least k' summed from the top, 100 cells, two series side by side, two points per row. */ form?: 'dots' | 'traveltime' | 'radialTime' | 'traces' | 'radial' | 'cumulative' | 'grid' | 'grouped' | 'dumbbell' | 'rose' | 'treemap' | 'multiples' | 'stock' | 'profile' | 'race' | 'spans' | 'census' | 'bar100' | 'meteo' | 'year'; /** 'dots': one dot per agency estimate. `kind` the band (a final value, an initial estimate, an automatic phone alert), `status` V (verified at the agency) or P (press only: drawn hollow, marked "reported"), `range` a whisker (initial estimates). */ dots?: { agency: string; type: string; value: number; kind: 'final' | 'initial' | 'alert'; status: 'V' | 'P'; range?: [number, number] | null; label: Record<Lang, string> }[]; /** 'traveltime': the S curve is `values2` (`label2`), `x` the distance in km, `values` the P time, in `unit` (s); each city a pair of marks joined by the S minus P gap; `cursor` (seconds, optional) a horizontal time line for the clip (the fronts' current time), none: static. */ points?: { id: string; name: Record<Lang, string>; km: number; p: number; s: number }[]; /** 'radialTime': `events` [lng, lat, depth km, magnitude, 'YYYY-MM-DD']; the circle is the time `span` (fractional years), the angle the date (clockwise from the top), the radius the depth (inner = shallower), the dot's AREA the magnitude (x3.16 per unit); events at or above `threshold` in the accent; the event dated `latest` pulses. */ events?: [number, number, number, number, string][]; span?: [number, number]; latest?: string; threshold?: number; /** 'radialTime': the pulse's phase 0..1 set by the clip, so an export is deterministic; none: the app's own clock (and a still ring under reduced motion). */ pulse?: number; /** 'traces': a record section of real seismograms, nearest station first. Each `samples` array (-1..1) is scaled to ITS OWN peak (amplitudes not comparable; the true `peak_counts` is kept), `dt` seconds apart from `t0` (seconds from the origin time); `p` and `s` the model (iasp91) arrival times in seconds from the origin; `km` the epicentral distance. `cursor` (seconds, optional, shared with the other forms) sweeps a time line for the clip. */ traces?: { station: string; name: Record<Lang, string>; km: number; dt: number; t0: number; samples: number[]; p: number; s: number; peak_counts: number }[]; /** 'spans', bars on a time line (core/chronology.ts), `cursor` the span lit. */ spans?: { id: string; label: Record<Lang, string>; from: number; to: number }[]; /** 'stock': a count on a date each year as a cumulative step line, grown to `cursor` (a fractional index; none: in full). */ cursor?: number; /** The epochs' groups the map runs (fx.hectareRise.groups): the epoch label names the group's range. */ groups?: number[]; /** A stock over GHSL's epochs (x their end years, the first "before"): named by their ranges, never as single years. */ epochs?: boolean; /** multiples: one small chart per unit, on the common scale `max`. */ units?: { id?: string; name: string; values: (number | null)[]; /** The unit's outline and its shared border as SVG paths in a 0..100 box (north up), and its figures: a small map per cell. */ shape?: string; border?: string; facts?: { pop: number; change: number; density: number; degurba: 'city' | 'town' | 'rural' | null } }[]; /** The note on the gray band over the minutes with no value after the last one (`{from}` = the first such x; "\n" splits the two lines). */ gap?: Record<Lang, string>; values2?: (number | null)[]; label2?: Record<Lang, string>; label: Record<Lang, string>; unit?: string | null; x: (number | string)[]; /** The x names in each language (a category's name in the clip's own), over `x`. */ xl?: Record<Lang, string[]>; values: (number | null)[]; note?: Record<Lang, string> | null; /** A fixed top of the scale (100 for shares), so two places compare by eye. */ max?: number; /** A fixed floor of the scale (a height profile on the place's whole relief, 'profile'). */ min?: number; /** The common (English) name of each x, where the source gives one (the species of Manhattan's register). */ common?: (string | null)[]; /** The x drawn in the accent (the censuses the story speaks of), the x whose value carries the note's star (a change of definition), a faint vertical mark at an x (the Landsat epoch on screen, set by the clip). */ lit?: (number | string)[]; star?: (number | string)[]; mark?: { x: number; label: string }; /** A norm to read the values against (a dashed line), e.g. the WHO guideline. */ ref?: { value: number; label: Record<Lang, string> }; /** The race turning into a dumbbell of another measure, `t` 0..1 (ui/race-morph.ts). */ morph?: RaceMorph; /** A permanent key of the two ends, and one ink for both (the `from` end hollow, the other filled), as the scene it follows. */ legend?: { from: Record<Lang, string>; to: Record<Lang, string> }; ink?: string; /** The rows shown (the first `rows`), the others kept as room; all when absent. */ rows?: number; /** The value printed at the end of each bar (the figures are the point, not only the shape). */ showValues?: boolean; /** Width over height of the plot (the kit's cards are near 4:3 when the default is 2.5:1). */ aspect?: number; /** The stock is counted on 1 January, so a rise to the point of year Y happened DURING the year before: the annotation says "+16,580 in 2014" for the rise from 1 Jan 2014 to 1 Jan 2015. */ risesDuring?: boolean; /** The date convention written over the plot: `other` for every point, `last` for the last (a partial year), `{year}` replaced. */ stockLabel?: { other: Record<Lang, string>; last: Record<Lang, string> }; /** The names written beside the first row's bars (direct labels), no key under the chart. */ directLabels?: boolean; /** The series lit ('a' or 'b'); the other drawn at 35 % (the chart's side of the highlight to the map). */ uatFocus?: 'a' | 'b'; /** The bars drawn to this share of their length (0..1) and their values hidden until whole: the bars grow from zero. */ grow?: number; /** The names of the two series, for a two-colour key under the chart. */ keys?: { a: Record<Lang, string>; b: Record<Lang, string> }; /** The second series' own colour (the video kit's neutral), the first keeps the theme's accent. */ colors?: { b?: string; bStroke?: string; /** The a bars' own edge (kept at full strength when they dim), and series b hatched (light with dark stripes), so the two never read as one green */ aStroke?: string; hatch?: boolean }; /** False = no row label column (a one-row chart whose range is in its title) */ rowLabels?: boolean; /** Each bar's own data color (the map's classes, in order), outlined in `barStroke` so a pale class keeps 3:1 on the card. */ barColors?: string[]; barStroke?: string; /** A fixed axis with ticks, a band of ±`band` around each `from`, the ends' own colours, and the values written only on the rows named in `valuesOn` (as "model X · study Y"). */ axis?: { min: number; max: number; step: number }; band?: number; /** A band per row, [low, high] (the ensemble's p10 to p90 of the day's high), drawn behind the `to` dot; null: none. */ bands?: ([number, number] | null)[]; endColors?: { from: string; to: string; band?: string }; valuesOn?: string[]; /** A day forecast in columns (3 to 4), as a weather app lays it out. Per column: `label` the day's name, `date` 'DD/MM', `now` the current conditions (`t` its temperature drawn large, no low), `tmax` / `tmin` the day's high and low (°C, rounded on screen), `code` the WMO weather code (the sky icon), `night` the moon for a clear code 0, `windDir` degrees the wind blows FROM (the arrow points where it blows to), `windKmh`, `precipPct` the chance of precipitation (none drawn when null), `band` the ensemble's p10-p90 of the high (a bar on a scale common to all columns, the high a dot on it); `bandNote` the line under the columns. `grow` (0..1) brings the columns in from the left. */ meteo?: { cols: { label: Record<Lang, string>; date: string; now?: boolean; tmax: number | null; tmin: number | null; t?: number | null; code: number | null; night?: boolean; windDir: number | null; windKmh: number | null; precipPct: number | null; band: [number, number] | null; /** the models' range of the low, drawn under it */ bandMin?: [number, number] | null }[]; bandNote: Record<Lang, string> }; endNames?: { from: Record<Lang, string>; to: Record<Lang, string> }; /** One season's measure over the twelve months: the season's months (1-12) in its colour, its symbol, whole numbers or one decimal. */ year?: { months: number[]; color: string; symbol: 'blossom' | 'sun' | 'leaf' | 'snow'; whole?: boolean } }
/** The race's rows moving to a dumbbell's (two shares per unit, 0-100, old `a` and new
 *  `b`), the bars shrinking to the line between the two dots; `lit`: the units lit now; `exception` drawn in the accent. */
export interface RaceMorph { t: number; rows: { name: string; a: number; b: number }[]; lit?: string[]; exception?: string; label: Record<Lang, string>; legend: Record<Lang, [string, string]>; /** A short note after the legend (the measure's limit). */ sub?: Record<Lang, string> }
export interface LayerManifest { source: string; license: string; /** Null when no extraction date is stated (a layer the map streams live, pipeline/tools/manifest_backfill.py), so every reader checks it. */ extracted: string | null; osm_data_date?: string | null; count: number; /** File name to the first 16 hex characters of its SHA-256, written by the pipeline (checked by pipeline/verify.py, and in the viewer by core/file-digest.ts). */ files?: Record<string, string>; paths?: Record<string, string>; stats: Record<string, number | string | null>; series?: Series[] }
export type Manifest = Record<string, LayerManifest>;

const memory = new Map<string, Manifest>();
/** A manifest kept in memory for a place with no folder (a `loc-` place): useManifest returns it and fetches nothing. */
export function putMemoryManifest(id: string, data: Manifest): void { memory.set(id, data); registerDataPaths(id, data); }
export const memoryManifest = (id: string): Manifest | null => memory.get(id) ?? null;

export function useManifest(place: { id: string } | null): Manifest | null {
  const [manifest, setManifest] = useState<{ id: string; data: Manifest } | null>(null);
  const id = place?.id ?? null;
  useEffect(() => {
    // null: not asked for yet (the app's start globe before the visitor shows interest in a place)
    if (id === null || memory.has(id)) return;
    let alive = true;
    // With a time limit and its answer checked; a missing manifest is said (get-data.ts), the texts read "-".
    getData<Manifest>(dataUrl(`data/${id}/manifest.json`))
      .then((data) => {
        if (data) registerDataPaths(id, data);
        if (!alive) return;
        setManifest(data ? { id, data } : null);
        // The manifest's digests checked against the files served, only when asked (?f=verify-data).
        if (data && verifyOn()) void verifyPlace(id, data, (layer: string, name: string) => [dataUrl(`data/${id}/${name}`), dataUrl(`data/${id}/${layer}/${name}`)]);
      })
      .catch(() => alive && setManifest(null));
    return () => { alive = false; };
  }, [id]);
  if (id === null) return null;
  const held = memory.get(id);
  if (held) return held;
  return manifest?.id === id ? manifest.data : null;
}

/** A story may ask for the dot as the thousands separator in every language (`thousands: '.'`);
 *  the clip sets it per frame (ui/clip-overlay.ts) and per chart (prepareCharts). The decimal sign stays the language's. */
let thousands: string | null = null;
export const setThousands = (sep: string | null | undefined) => { thousands = sep ?? null; };
export function fmtNum(v: number, lang: Lang, opts: Intl.NumberFormatOptions = {}): string {
  // Romanian groups its thousands always, from four digits (5.693; a browser's own rule may not).
  const f = new Intl.NumberFormat(lang === 'ro' ? 'ro-RO' : 'en-US', thousands || lang === 'ro' ? { ...opts, useGrouping: 'always' as never } : opts);
  // In Romanian the thousands are grouped with a (narrow, no-break) space, 1 033, never a dot; a story's own
  // `thousands` still wins.
  const sep = thousands ?? (lang === 'ro' ? '\u202f' : null);
  return sep ? f.formatToParts(v).map((p) => (p.type === 'group' ? sep : p.value)).join('') : f.format(v);
}
const num = (v: number, lang: Lang) => fmtNum(v, lang);
/** A year is never a quantity, so never grouped by thousands. A stat is a
 *  year when its key says so (`first_year`, `mappers_peak_year`, `year`, `since`) and it is a whole number from 1000 to 2999. */
export const isYearKey = (key: string) => /(^|_)(year|since)$/.test(key);
export const plainYear = (v: number) => String(v);

const COMPASS: Record<string, Record<Lang, string>> = {
  N: { ro: 'nord', en: 'north' }, NE: { ro: 'nord-est', en: 'north-east' }, E: { ro: 'est', en: 'east' }, SE: { ro: 'sud-est', en: 'south-east' },
  S: { ro: 'sud', en: 'south' }, SW: { ro: 'sud-vest', en: 'south-west' }, W: { ro: 'vest', en: 'west' }, NW: { ro: 'nord-vest', en: 'north-west' },
  // The Romanian letters pipeline/sources/wind_openmeteo.py writes (SV, V, NV): the same points, so the snapshot's wind reads as a word too.
  SV: { ro: 'sud-vest', en: 'south-west' }, V: { ro: 'vest', en: 'west' }, NV: { ro: 'nord-vest', en: 'north-west' },
};
const UNITS: Record<string, Record<Lang, string>> = { tone: { ro: 'tone', en: 'tonnes' }, t: { ro: 'tone', en: 'tonnes' } };

/** A text stat as the reader's language writes it: "1706.54 MWh" with the number formatted (and the unit translated
 *  when it is a word), a compass point as a word ("N" -> north / nord), a date as the day; any other text as it is. */
function textStat(v: string, lang: Lang): string {
  const c = COMPASS[v.trim().toUpperCase()];
  if (c) return c[lang];
  // A date (the moment a snapshot was read): the day as the reader writes it.
  const d = /^(\d{4})-(\d{2})-(\d{2})(?:T\d{2}:\d{2}(?::\d{2})?Z?)?$/.exec(v.trim());
  if (d) return new Date(Date.UTC(+d[1], +d[2] - 1, +d[3])).toLocaleDateString(lang === 'ro' ? 'ro-RO' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  const m = /^(-?\d+(?:\.\d+)?)(?:\s+(\S.*))?$/.exec(v.trim());
  if (!m) return v;
  const unit = m[2] ? UNITS[m[2].toLowerCase()]?.[lang] ?? m[2] : '';
  return `${Number(m[1]).toLocaleString(lang === 'ro' ? 'ro-RO' : 'en-US', { maximumFractionDigits: 1 })}${unit ? ` ${unit}` : ''}`;
}

export function extractedDate(iso: string, lang: Lang): string | null {
  const d = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso.trim());
  if (!d) return null;
  return new Date(Date.UTC(+d[1], +d[2] - 1, +d[3])).toLocaleDateString(lang === 'ro' ? 'ro-RO' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
}

/** Which date a layer may show, and what it is. `osm`: the day the OpenStreetMap data is from (the manifest's
 *  osm_data_date); `processed`: an OpenStreetMap layer with no such field, so only the day it was processed is known;
 *  `plain`: any other layer, its own `extracted` day as before. The run date of an OSM layer is never called the
 *  data's. */
export type SourceDateKind = 'osm' | 'processed' | 'plain';
export interface SourceDate { kind: SourceDateKind; iso: string; day: string }
const isDay = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v.trim());
/** True for a layer made of OpenStreetMap data (its source or licence names OpenStreetMap; ODbL alone is not enough). */
export const isOsmLayer = (e: { source?: string | null; license?: string | null } | null | undefined): boolean =>
  !!e && (/openstreetmap|\bOSM\b/i.test(e.source ?? '') || /openstreetmap|\bOSM\b/i.test(e.license ?? ''));
export function sourceDate(e: Pick<LayerManifest, 'source' | 'license' | 'extracted' | 'osm_data_date'> | null | undefined, lang: Lang): SourceDate | null {
  if (!e) return null;
  const osm = isDay(e.osm_data_date) ? e.osm_data_date.trim() : null;
  if (osm) { const day = extractedDate(osm, lang); return day ? { kind: 'osm', iso: osm.slice(0, 10), day } : null; }
  if (!isDay(e.extracted)) return null;
  const day = extractedDate(e.extracted, lang);
  return day ? { kind: isOsmLayer(e) ? 'processed' : 'plain', iso: e.extracted.trim().slice(0, 10), day } : null;
}
export function sourceDateText(d: SourceDate | null, lang: Lang, plain = '', iso = false): string | null {
  if (!d) return null;
  const day = iso ? d.iso : d.day;   // `iso`: the day as 2026-10-08, where the line already writes its dates so
  if (d.kind === 'osm') return lang === 'ro' ? `Date OpenStreetMap din ${day}` : `OpenStreetMap data of ${day}`;
  if (d.kind === 'processed') return lang === 'ro' ? `procesat ${day}` : `processed ${day}`;
  return plain ? `${plain} ${day}` : day;
}
/** The day a reader may take as the data's own: the OSM data date, or a plain layer's day; null for a processed OSM
 *  layer (the run date is not the data's: a legend's year, for one, then says nothing). */
export function dataDay(e: Pick<LayerManifest, 'source' | 'license' | 'extracted' | 'osm_data_date'> | null | undefined, lang: Lang): string | null {
  const d = sourceDate(e, lang);
  return d && d.kind !== 'processed' ? d.iso : null;
}

/** A share (per cent) as the nearest of a half, a third, a quarter, a fifth, a tenth, by the
 *  distance |share - fraction|; at an equal distance, the smaller fraction (the claim kept modest). */
export const FRACTIONS: { f: number; en: string; ro: string }[] = [
  { f: 1 / 10, en: 'a tenth', ro: 'o zecime' }, { f: 1 / 5, en: 'a fifth', ro: 'o cincime' }, { f: 1 / 4, en: 'a quarter', ro: 'un sfert' },
  { f: 1 / 3, en: 'a third', ro: 'o treime' }, { f: 1 / 2, en: 'a half', ro: 'o jumătate' },
];
export function fractionOf(pct: number, lang: Lang): string {
  const x = pct / 100;
  let best = FRACTIONS[0];
  // Smallest first: a later (larger) fraction wins only when strictly nearer.
  for (const c of FRACTIONS) if (Math.abs(x - c.f) < Math.abs(x - best.f) - 1e-12) best = c;
  return best[lang];
}

/** `key` cut at the last `sep` that leaves text on both sides, as `/^(.+)<sep>(.+)$/` would, in linear time (a key
 *  comes from a story's text). The match array shape: [key, before, after]; null when there is no such cut. */
function splitAround(key: string, sep: string): [string, string, string] | null {
  if (/[\n\r\u2028\u2029]/.test(key)) return null;
  for (let i = key.lastIndexOf(sep); i > 0; i = key.lastIndexOf(sep, i - 1)) {
    if (i + sep.length < key.length) return [key, key.slice(0, i), key.slice(i + sep.length)];
  }
  return null;
}

/** `{layer.<stat>-r<N>}` is the stat rounded to the
 *  nearest N (`{viewshed.cetatuia_city_km2-r5}`: 35.4 -> 35), `{layer.<stat>-d<N>}` to N decimals, unless the manifest has
 *  a stat of that very name. */
export function statOf(stats: Record<string, unknown> | undefined, key: string): unknown {
  if (!stats) return undefined;
  if (key in stats) return stats[key];
  // `{layer.<a>-over-<b>}` = how much larger stat a is than stat b, in per cent ((a / b - 1) x 100, to
  // one decimal), so a caption's "a third more" follows the two means (`{fog-air.pm25_fog-over-pm25_clear-frac}`).
  const o = splitAround(key, '-over-');
  if (o && typeof stats[o[1]] === 'number' && typeof stats[o[2]] === 'number' && (stats[o[2]] as number) > 0) return Number((((stats[o[1]] as number) / (stats[o[2]] as number) - 1) * 100).toFixed(1));
  // `{layer.<a>-minus-<b>}` = stat a less stat b, both numbers of the manifest (`{dish-places.places-minus-on_plate}`:
  // the places beyond the plate), never typed.
  const mi = splitAround(key, '-minus-');
  if (mi && typeof stats[mi[1]] === 'number' && typeof stats[mi[2]] === 'number') return (stats[mi[1]] as number) - (stats[mi[2]] as number);
  const r = /^(.+)-([rd])(\d+)$/.exec(key);
  const v = r ? (r[1] in stats ? stats[r[1]] : statOf(stats, r[1])) : undefined;
  if (!r || typeof v !== 'number') return undefined;
  // `-r<N>`: to the nearest N; `-d<N>`: to N decimals (`{isovist.unirii_ha_median-d1}`: 2.58 -> 2.6).
  return r[2] === 'r' ? Math.round(v / Number(r[3])) * Number(r[3]) : Number(v.toFixed(Number(r[3])));
}

export function unknownStat(stats: Record<string, unknown> | undefined, key: string): boolean {
  const m = /^(.+)_count$/.exec(key);
  return !!m && !!stats && stats[`with_${m[1]}_pct`] === 0;
}

/** Fills {layer.count} and {layer.<stat>} in a text from the manifest, so texts follow the data. A value the place
 *  does not have shows as `missing` ("-" for readers; null keeps the placeholder, for callers that test for it). */
export function fillNumbers(text: string, manifest: Manifest | null, lang: Lang, missing: string | null = '-'): string {
  return stripMarks(fillMarked(text, manifest, lang, missing));
}
/** The same with the `[[stressed]]` words' brackets kept, for the drawing that stresses them (core/text-marks.ts). */
export function fillMarked(text: string, manifest: Manifest | null, lang: Lang, missing: string | null = '-'): string {
  return text.replace(/\{([\w-]+)\.([\w-]+)\}/g, (match, layer: string, key: string) => {
    // While the manifest loads (or when it never does) a figure reads as `missing` ("-"), never as the raw {layer.key}.
    if (!manifest) return missing ?? match;
    const entry = manifest[layer];
    // `{layer.<pct>-frac}`, a share in words (fractionOf).
    const frac = /^(.+)-frac$/.exec(key), pct = frac ? statOf(entry?.stats, frac[1]) : undefined;
    if (frac && typeof pct === 'number') return fractionOf(pct, lang);
    // `{layer.extracted}`, the day the layer's data was extracted (the manifest's own field, never typed).
    if (key === 'extracted' && !(entry?.stats && 'extracted' in entry.stats)) return entry?.extracted ? extractedDate(entry.extracted, lang) ?? missing ?? match : missing ?? match;
    if (unknownStat(entry?.stats, key)) return missing ?? match;
    const value: unknown = key === 'count' ? entry?.count : statOf(entry?.stats, key);
    // `{layer.osm_data_date}`, the day the OSM extract was cut (the file's header), written as a date.
    if (key === 'osm_data_date' && typeof value === 'string') return extractedDate(value, lang) ?? missing ?? match;
    if (typeof value === 'number') return isYearKey(key) && Number.isInteger(value) && value >= 1000 && value <= 2999 ? plainYear(value) : num(value, lang);
    if (typeof value === 'string' && isYearKey(key) && /^[12]\d{3}$/.test(value.trim())) return value.trim();  // a year kept as text
    if (typeof value === 'string' && value.trim()) return textStat(value, lang);
    return missing ?? match;
  });
}
