// The "First tour" of a point with no place of its own: a PURE function of the synthetic place (core/loc-place.ts),
// the modules this build ships and a seed, that gives a story in the published schema (schemas/story.schema.json) for
// the existing Story and Play, or the reason it gives none. No fetch, no clock, no map, no React. Only reached behind
// the `loc` flag (core/loc-flag.ts, off by default).
//
// What it holds to:
//   - a figure or a name reaches a line only as `{layer.key}`; the values are in the `manifest` returned WITH the story
//     (the shape of data/<place>/manifest.json, each entry naming its source), because a `loc-` place has no folder and
//     nothing may fetch one for it. Whoever plays the story hands that manifest to the player. Null over wrong: a value
//     the inputs do not carry is not in the manifest, and its line is not written;
//   - a layer is shown only when the planet cascade resolved it AND something can draw it: the base map, or a module
//     this build ships whose sources the place has. A layer that cannot be shown gets one line on the last step and a
//     row in `absences`, never a silent gap;
//   - the seed (core/story-template/seed.ts over the ~100 m cell of core/loc-point.ts) picks only among the wording
//     variants of core/loc-story-text.ts, the side the camera turns to and the closing question: never a figure, never
//     a step. The same input gives the same story byte for byte;
//   - the hours of the Sun are local mean solar time (core/sun-day.ts): the zone of a bare point is not known and is
import { UNKNOWN_H } from './building-look';
import { GLOBAL_REGISTRY, type Registry } from './layer-cascade/resolve';
import { PLANET_LABEL, type PlanetResolution } from './layer-cascade/planet';
import { planetCreditKey } from './layer-cascade/global-sources';
import { LOC_HEIGHT_ORDER, locHeightShares, type LocHeightSrc } from './loc-buildings';
import { builtFigures, WORLDCOVER_KEYS, type FiguresResult, type FiguresWhy } from './loc-figures';
import { locText } from './loc-link';
import { GEONAMES_CREDIT, LOC_NEAR_KM, type LocPlace } from './loc-place';
import { LOC_STORY_TEXT as T, TOUR_LAYERS, type Text, type TourLayer } from './loc-story-text';
import { hhmm } from './noaa';
import { rngOf, type Rng } from './story-gen/prng';
import { needsDe } from './story-template/reader';
import { seedOf } from './story-template/seed';
import type { Story, StoryStep } from './stories';
import { polarAt, sunDaySolar, type SunDay } from './sun-day';

/** The template's version: a part of the seed and of nothing else. Raise it when a text or a camera changes. */
export const LOC_STORY_VERSION = 1;
/** The year whose solstices the Sun step reads. */
export const LOC_STORY_YEAR = 2027;
/** The module that draws each layer of the tour; the base map draws a layer the cascade marks `via: 'basemap'`. */
export const LOC_STORY_MODULES: Record<TourLayer, string> = { landcover: 'acoperire', growth: 'crestere', buildings: 'cladiri-3d' };
/** Why a module of the tour must be in the public build (the reason written in scripts/public-allow.mjs requiredContent). */
export const LOC_STORY_REASON = 'drumul principal';

/** A module this build ships: its id and the place sources it needs (the registry's `requires`). */
export interface LocStoryModule { id: string; requires: readonly string[] }

export interface LocStoryInput {
  loc: LocPlace;
  /** The ~100 m cell of the point: `snapCell(lat, lon).key` (core/loc-point.ts). */
  cell: string;
  /** The modules of this build (the single source: the module registry, in the public bundle already the shipped set). */
  modules: readonly LocStoryModule[];
  /** The buildings INSIDE the area (the boundary or the circle), counted per height source by whoever read the tiles;
   *  null when nobody counted: then no count and no share is said. Never the counts of a whole tile file. */
  buildings?: { counts: Partial<Record<LocHeightSrc, number>> } | null;
  /** The shares counted inside the area from the planet class tiles (core/loc-figures.ts), per layer. `undefined`: nobody
   *  counted (nothing is said, nothing is listed as missing); a result with `none`: counted and there is no honest
   *  figure (the reason is listed in `absences`). Every figure said reaches a line as a token of the manifest. */
  figures?: { landcover?: FiguresResult | null; growth?: FiguresResult | null };
  /** The visitor's own step (userdata/your-data-step.ts `yourDataStep`), placed before the end as it is; null: none. */
  yourData?: StoryStep | null;
  /** The theme; default the synthetic place's own (`place.defaultTheme`). */
  theme?: string;
  /** Default: `seedOf(cell, LOC_STORY_VERSION)`. */
  seed?: number;
  registry?: Registry;
}

/** One entry of the manifest the story's tokens read (the fields of data/<place>/manifest.json the player uses). */
export interface LocManifestEntry { source: string; license: string | null; extracted: null; count: number; stats: Record<string, number | string> }
export type LocManifest = Record<string, LocManifestEntry>;

export type LocAbsenceWhy = 'no-data' | 'no-module' | 'not-counted' | 'no-place' | 'no-population' | 'no-sun';
/** What the tour does not show, and why (for the report and the layer list; the story says it in its own words). */
export interface LocAbsence { what: string; why: LocAbsenceWhy; detail: Text }

export type LocStoryResult =
  | { story: Story; manifest: LocManifest; seed: number;
      absences: LocAbsence[];
      /** Modules the tour would turn on and this build does not ship, each with the reason for requiredContent. */
      needs: { module: string; layer: TourLayer; reason: string }[] }
  | { skip: string };

type Cam = StoryStep['cam'];
const r5 = (n: number) => Number(n.toFixed(5));
const say = (...parts: (Text | null | false | undefined)[]): Text => {
  const xs = parts.filter((p): p is Text => !!p);
  return { en: xs.map((x) => x.en).join(' '), ro: xs.map((x) => x.ro).join(' ') };
};

/** "n46771-e23592": the cell key in the letters a story id may have. null: not a cell key. */
export function locCellId(cell: string): string | null {
  const m = /^(-?)(\d+)_(-?)(\d+)$/.exec(cell);
  return m ? `${m[1] ? 's' : 'n'}${m[2]}-${m[3] ? 'w' : 'e'}${m[4]}` : null;
}

const dur = (min: number) => { const t = Math.round(min); return `${Math.floor(t / 60)} h ${t % 60} min`; };
/** A solar minute of a date at a longitude, as the UTC clock a step's `t` is written in. */
function utcOf(date: string, solarMin: number, lon: number): string {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d, 0, Math.round(solarMin - lon * 4))).toISOString().slice(0, 16);
}

/** What the point's global layers lack beyond the tour's own (the registry's answer for the point), as the end step's
 *  bullets: a set that does not reach the point first, then a layer no open global source has, then global data not on
 *  the map yet; at most two, one line per kind of layer (trees and their canopy are one). The base map's layers, the
 *  boundary and the layers not served yet say nothing here (the area's step names the boundary). */
export function pointGaps(layers: readonly PlanetResolution[], titleOf: (layer: string) => Text): Text[] {
  const order: Record<string, number> = { 'outside-coverage': 0, 'no-global': 1, 'global-not-cut': 2 };
  const skip = new Set<string>([...TOUR_LAYERS, 'admin-boundary']);
  const miss = layers.filter((r): r is Extract<PlanetResolution, { source: 'unavailable' }> => r.source === 'unavailable' && r.why in order && !skip.has(r.layer));
  const has = new Set(miss.map((r) => r.layer));
  const lines = miss.filter((r) => !(r.layer === 'trees' && has.has('trees-canopy')))
    .sort((a, b) => order[a.why] - order[b.why])
    .slice(0, 2)
    .map((r) => {
      const t = titleOf(r.layer), tpl = T.end.gaps[r.why as keyof typeof T.end.gaps];
      const low = (s: string) => (/^[A-Z][a-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s);
      return { en: tpl.en.replace('{title}', low(t.en)).replace('{Title}', t.en), ro: tpl.ro.replace('{title}', low(t.ro)).replace('{Title}', t.ro) };
    });
  return lines;
}

/** The "First tour" of a point: the story, the manifest its figures are read from, and what it could not show. */
export function locStory(input: LocStoryInput): LocStoryResult {
  const { loc } = input;
  const cellId = locCellId(input.cell);
  if (!cellId) return { skip: `"${input.cell}" is not a cell key (snapCell().key)` };
  if (!loc?.place || !Number.isFinite(loc.loc?.lat) || !Number.isFinite(loc.loc?.lon) || Math.abs(loc.loc.lat) > 90 || Math.abs(loc.loc.lon) > 180) return { skip: 'not a point on the globe' };
  const seed = input.seed ?? seedOf(input.cell, LOC_STORY_VERSION);
  const rng: Rng = rngOf(seed);
  const registry = input.registry ?? GLOBAL_REGISTRY;
  const { lat, lon } = loc.loc;
  const manifest: LocManifest = {};
  const absences: LocAbsence[] = [];
  const needs: { module: string; layer: TourLayer; reason: string }[] = [];
  const entry = (id: string, source: string, license: string | null, stats: Record<string, number | string>, count = 0) => { manifest[id] = { source, license, extracted: null, count, stats }; };
  const titleOf = (layer: string): Text => registry.layers[layer]?.title ?? { en: layer, ro: layer };

  // The seed's draws, all of them, in one fixed order (a step that is left out still takes its draw).
  const turn = rng.pick([1, -1] as const);
  const v = { where: rng.int(0, 1), area: rng.int(0, 1), landcover: rng.int(0, 1), growth: rng.int(0, 1), buildings: rng.int(0, 1), sun: rng.int(0, 1), question: rng.int(0, T.end.question.length - 1), end: rng.int(0, 1) };

  // ---- what can be shown ----
  const sources = new Set(Object.keys(loc.place.sources ?? {}));
  const shipped = new Map(input.modules.map((m) => [m.id, m] as const));
  const show: Partial<Record<TourLayer, { r: Extract<PlanetResolution, { source: 'planet' }>; module: string | null }>> = {};
  const lost: { layer: TourLayer; line: Text }[] = [];
  for (const layer of TOUR_LAYERS) {
    const r = loc.layers.find((x) => x.layer === layer);
    if (!r || r.source !== 'planet') {
      lost.push({ layer, line: T.end.missing[layer] });
      absences.push({ what: layer, why: 'no-data', detail: r && r.source === 'unavailable' ? r.reason : { en: `${titleOf(layer).en}: not a layer of the registry`, ro: `${titleOf(layer).ro}: nu e un strat al registrului` } });
      continue;
    }
    const id = LOC_STORY_MODULES[layer], m = shipped.get(id);
    const module = m && m.requires.every((s) => sources.has(s)) ? id : null;
    if (!m) needs.push({ module: id, layer, reason: LOC_STORY_REASON });
    if (!module && r.via !== 'basemap') {
      lost.push({ layer, line: T.end.notDrawn[layer] });
      absences.push({ what: layer, why: 'no-module', detail: { en: `${r.name}: resolved for the point; the module ${id} is ${m ? 'shipped but the place lacks a source it requires' : 'not in this build'}`, ro: `${r.name}: rezolvat pentru punct; modulul ${id} ${m ? 'e livrat, dar locului îi lipsește o sursă cerută' : 'nu e în acest build'}` } });
      continue;
    }
    show[layer] = { r, module };
    entry(`loc-${layer}`, r.citation, r.license, { source: r.name, label_en: PLANET_LABEL[r.label].en, label_ro: PLANET_LABEL[r.label].ro });
  }

  // ---- the figures ----
  entry('loc', T.sources.point, null, { coords: locText(loc.loc) });
  const near = loc.nearest, km = loc.nearestKm;
  const pop = near && typeof near.population === 'number' && Number.isFinite(near.population) && near.population > 0 ? near.population : null;
  if (near && km !== null) entry('loc-near', GEONAMES_CREDIT.text, GEONAMES_CREDIT.license ?? null, { name: near.name.trim(), km, ...(pop !== null ? { population: pop } : {}) });
  else { entry('loc-near', T.sources.nearLimit, GEONAMES_CREDIT.license ?? null, { limit_km: LOC_NEAR_KM }); absences.push({ what: 'nearest place', why: 'no-place', detail: { en: `no GeoNames place within ${LOC_NEAR_KM} km`, ro: `niciun loc GeoNames la mai puțin de ${LOC_NEAR_KM} km` } }); }
  if (near && pop === null) absences.push({ what: 'population', why: 'no-population', detail: { en: 'GeoNames has no population for the nearest place', ro: 'GeoNames nu are populația celui mai apropiat loc' } });
  const b = loc.boundary;
  if (b.kind === 'admin') entry('loc-area', b.citation, b.license, { source: registry.layers['admin-boundary']?.planet?.find((e) => e.set === b.set)?.name ?? b.set, ...(b.name ? { name: b.name } : {}) });
  else entry('loc-area', T.sources.circle, null, { radius_km: b.radiusKm });

  const counts = input.buildings?.counts ?? null;
  const total = counts ? LOC_HEIGHT_ORDER.reduce((a, k) => a + Math.max(0, Math.floor(counts[k] ?? 0)), 0) : null;
  if (show.buildings && total !== null && total > 0) {
    const share = locHeightShares(counts!);
    const e = manifest['loc-buildings'];
    e.count = total;
    Object.assign(e.stats, { known_pct: Number((100 - share.unknown).toFixed(1)), modeled_pct: Number((share.ua + share.globfp).toFixed(1)), unknown_m: UNKNOWN_H });
  } else if (show.buildings && total === null) absences.push({ what: 'building counts', why: 'not-counted', detail: { en: 'the buildings inside the area were not counted', ro: 'clădirile din zonă nu au fost numărate' } });

  // The area's shares (core/loc-figures.ts), whole percents: a figure of reduced-resolution tiles is not given to the decimal.
  // `said.landcover` lists the classes a line says (the two largest from one percent up); `said.growth` the built-up lines.
  const said: { landcover: string[]; growth: 'built' | 'few' | 'none' | null } = { landcover: [], growth: null };
  const figuresOf = (layer: 'landcover' | 'growth') => {
    const given = input.figures?.[layer];
    if (given === undefined || !show[layer]) return null;
    if (!given || 'none' in given) {
      const why: FiguresWhy | 'none' = given && 'none' in given ? given.none : 'no-data';
      const name = layer === 'landcover' ? 'land cover' : 'built-up age', nameRo = layer === 'landcover' ? 'acoperirea terenului' : 'vârsta construcțiilor';
      absences.push({ what: `${layer} figures`, why: 'not-counted', detail: { en: `the shares of ${name} inside the area were not counted (${why})`, ro: `ponderile pentru ${nameRo} din zonă nu au fost numărate (${why})` } });
      return null;
    }
    return given.figures;
  };
  const stamp = (f: NonNullable<ReturnType<typeof figuresOf>>): Record<string, number | string> => ({ pixel_m: f.pixelM, pixels: f.measured, zoom: f.zoom, ...(f.source.version ? { version: f.source.version } : {}) });
  const lc = figuresOf('landcover');
  if (lc && show.landcover) {
    const pct = Object.fromEntries(WORLDCOVER_KEYS.map((k) => [k, Math.round(lc.shares[k] ?? 0)] as const));
    const top = WORLDCOVER_KEYS.filter((k) => pct[k] >= 1).sort((a, b) => (lc.shares[b] ?? 0) - (lc.shares[a] ?? 0)).slice(0, 2);
    if (top.length) {
      Object.assign(manifest['loc-landcover'].stats, ...WORLDCOVER_KEYS.filter((k) => pct[k] >= 1).map((k) => ({ [`${k}_pct`]: pct[k] })), stamp(lc));
      manifest['loc-landcover'].count = lc.measured;
      said.landcover = top;
    }
  }
  const gr = figuresOf('growth');
  if (gr && show.growth) {
    const b = builtFigures(gr), whole = Math.round(b.built_pct);
    Object.assign(manifest['loc-growth'].stats, { ...(whole >= 1 ? { built_pct: whole } : {}), ...(whole >= 1 && b.half_year !== null ? { half_year: b.half_year } : {}), ...stamp(gr) });
    manifest['loc-growth'].count = gr.measured;
    said.growth = b.built_pct <= 0 ? 'none' : whole >= 1 ? 'built' : 'few';
  }

  // The Sun: the two solstices of LOC_STORY_YEAR, in local mean solar time.
  const june = `${LOC_STORY_YEAR}-06-21`, dec = `${LOC_STORY_YEAR}-12-21`;
  const sj = sunDaySolar(june, lon, lat), sd = sunDaySolar(dec, lon, lat);
  const pj = polarAt(june, lat), pd = polarAt(dec, lat);
  const dayDate = pj === 'day' ? june : pd === 'day' ? dec : null, nightDate = pj === 'night' ? june : pd === 'night' ? dec : null;
  let long: SunDay | null = null, short: SunDay | null = null;
  if (sj && sd) [long, short] = sj.length >= sd.length ? [sj, sd] : [sd, sj];
  const sunStats: Record<string, number | string> = {};
  if (long && short) Object.assign(sunStats, { long_date: long.date, long_sunrise: hhmm(long.sunrise), long_sunset: hhmm(long.sunset), long_length: dur(long.length), short_date: short.date, short_length: dur(short.length) });
  if (dayDate) sunStats.day_date = dayDate;
  if (nightDate) sunStats.night_date = nightDate;
  const sunKind: 'days' | 'polar' | null = long && short ? 'days' : dayDate || nightDate ? 'polar' : null;
  if (sunKind) entry('loc-sun', T.sources.sun, null, sunStats);
  else absences.push({ what: 'sun', why: 'no-sun', detail: { en: 'the almanac gives no sunrise and no polar day for the solstices here', ro: 'almanahul nu dă nici răsărit, nici zi polară la solstiții aici' } });

  // ---- the steps ----
  const c: [number, number] = [r5(lon), r5(lat)];
  const cam = (zoom: number, bearing: number, pitch: number): Cam => [c[0], c[1], zoom, bearing === 0 ? 0 : turn * bearing, pitch];
  const cue = (text: Text) => [{ at: 0.4, text }];
  const info = (layer: TourLayer): Text | undefined => { const s = show[layer]; return s ? { ...PLANET_LABEL[s.r.label] } : undefined; };
  const mods = (layer: TourLayer): string[] => (show[layer]?.module ? [show[layer]!.module as string] : []);
  const credit = (layer: TourLayer): string[] => (show[layer] ? [planetCreditKey(show[layer]!.r)] : []);
  const noon = long ? utcOf(long.date, long.noon, lon) : utcOf(dayDate ?? `${LOC_STORY_YEAR}-03-20`, 720, lon);
  // Nothing named and nothing built is known around the point (open water, ice, desert): the tour keeps to the point,
  // the ground, the Sun and what is missing.
  const bare = !near && !(total !== null && total > 0);
  const steps: StoryStep[] = [];

  const whereText = near && km !== null
    ? say(T.where.point, km < 1 ? T.where.beside : T.where.near, pop !== null ? T.where.population : T.where.noPopulation)
    : say(T.where.point, T.where.none);
  steps.push({ cam: cam(10.5, 0, 0), duration: 7, modules: [], title: T.where.title, chapter: T.where.chapter, text: whereText,
    short: cue((near && km !== null ? (km < 1 ? T.where.cueBeside : T.where.cueNear) : T.where.cueNone)[v.where]), ...(near ? { credits: ['geonames'] } : {}) } as StoryStep);

  if (!bare) {
    steps.push({ cam: cam(12.4, 10, 30), duration: 7, modules: [], title: T.area.title, chapter: T.area.chapter,
      text: b.kind === 'admin' ? say(b.name ? T.area.adminNamed : T.area.admin, T.area.adminSource) : say(T.area.circle, T.area.circleNot),
      short: cue((b.kind === 'admin' ? T.area.cueAdmin : T.area.cueCircle)[v.area]), ...(b.kind === 'admin' ? { credits: [planetCreditKey(b)] } : {}) } as StoryStep);
  }

  if (show.landcover) {
    const s = show.landcover;
    steps.push({ cam: cam(13, 20, 35), duration: 7, modules: mods('landcover'), title: T.landcover.title, chapter: T.landcover.chapter, info: info('landcover'),
      text: say(T.landcover.what, T.landcover.source, ...said.landcover.map((k, i) => T.landcover.share[k as (typeof WORLDCOVER_KEYS)[number]][i ? 'next' : 'first']), said.landcover.length > 0 && (manifest['loc-landcover'].stats.version ? T.landcover.pixelsVersion : T.landcover.pixels),
        s.r.reduced && !said.landcover.length && T.reduced, s.r.treapta === 'modeled' && T.estimated), short: cue(T.landcover.cue[v.landcover]), credits: credit('landcover') } as StoryStep);
  }

  if (show.growth && !bare) {
    const s = show.growth;
    steps.push({ cam: cam(13.4, 30, 40), duration: 7, modules: mods('growth'), title: T.growth.title, chapter: T.growth.chapter, info: info('growth'),
      text: say(T.growth.what, T.growth.not, T.growth.source, said.growth === 'built' && T.growth.built, said.growth === 'built' && manifest['loc-growth'].stats.half_year !== undefined && T.growth.half,
        said.growth === 'few' && T.growth.few, said.growth === 'none' && T.growth.noBuilt, said.growth && (manifest['loc-growth'].stats.version ? T.growth.pixelsVersion : T.growth.pixels),
        s.r.reduced && !said.growth && T.reduced, s.r.treapta === 'modeled' && T.estimated), short: cue(T.growth.cue[v.growth]), credits: credit('growth') } as StoryStep);
  }

  const built = !!show.buildings && !bare;
  if (built) {
    const some = total !== null && total > 0, st = manifest['loc-buildings'].stats;
    const text = total === null ? say(T.buildings.source, T.buildings.notCounted)
      : !some ? say(T.buildings.none)
        : say(needsDe(total) ? T.buildings.countDe : T.buildings.count, (st.known_pct as number) <= 0 ? T.buildings.noHeights : (st.known_pct as number) >= 100 ? T.buildings.allHeights : T.buildings.heights, (st.modeled_pct as number) > 0 && T.buildings.modeled, (st.modeled_pct as number) > 0 && T.estimated);
    steps.push({ cam: cam(15.2, 50, 58), duration: 9, modules: mods('buildings'), title: T.buildings.title, chapter: T.buildings.chapter, info: info('buildings'),
      text, short: cue((total === 0 ? T.buildings.cueNone : T.buildings.cue)[v.buildings]), credits: credit('buildings') } as StoryStep);
  }

  if (sunKind) {
    const sunCam = built ? cam(15.5, 70, 60) : cam(12.6, 40, 45);
    const keep = built ? mods('buildings') : [];
    if (sunKind === 'days' && long) {
      steps.push({ cam: sunCam, duration: 10, modules: keep, title: T.sun.title, chapter: T.sun.chapter, t: utcOf(long.date, long.sunrise, lon), t2: utcOf(long.date, long.sunset, lon),
        text: say(T.sun.long, T.sun.lengths, T.sun.solar, T.sun.flat), short: cue(T.sun.cue[v.sun]) } as StoryStep);
    } else {
      const lines = [dayDate ? T.sun.polarDay : null, nightDate ? T.sun.polarNight : null];
      const cues = [dayDate ? T.sun.cuePolar[0] : null, nightDate ? T.sun.cuePolar[1] : null].filter((x): x is Text => !!x);
      steps.push({ cam: sunCam, duration: 8, modules: keep, title: T.sun.title, chapter: T.sun.chapter, t: noon,
        text: say(...lines, T.sun.flat), short: cue(cues[v.sun % cues.length]) } as StoryStep);
    }
  }

  if (input.yourData) steps.push(structuredClone(input.yourData));

  const question = T.end.question[v.question];
  // Every layer of the tour has data here: the bullets say what the point's other global layers lack (at most two, the
  // point's own gaps first), none lacking, no bullet; a layer of the tour missing: the cue as before (the text names it)
  const gaps = lost.length ? [] : pointGaps(loc.layers, titleOf);
  steps.push({ cam: cam(11.5, 0, 0), duration: 8, modules: [], title: T.end.title, chapter: T.end.chapter,
    text: say(...(lost.length ? lost.map((l) => l.line) : [T.end.complete]), lost.length > 0 && T.end.gap, lost.length > 0 && T.end.page, T.end.actions, question),
    short: lost.length ? cue(T.end.cue[v.end]) : gaps.map((text, i) => ({ at: 0.4 + i * 0.25, text })), kitCard: { kind: 'takeaway', headline: question, at: 1.5 } } as StoryStep);

  const modules = [...new Set(steps.flatMap((s) => s.modules ?? []))];
  const story = {
    id: `mine-loc-${cellId}`, day: 0, challenge: T.story.challenge, place: loc.place.id,
    title: T.story.title, objective: T.story.objective,
    theme: input.theme ?? loc.place.defaultTheme, modules, t: noon,
    clip: { text: 'short', clock: false, yearCounter: false },
    cover: { step: 0, at: 0.5, text: T.story.cover, dek: T.story.dek },
    steps,
  } as unknown as Story;
  // through JSON: the story as its file would hold it (no undefined field)
  return { story: JSON.parse(JSON.stringify(story)) as Story, manifest, seed, absences, needs };
}
