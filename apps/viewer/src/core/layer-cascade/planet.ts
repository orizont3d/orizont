import { GLOBAL_REGISTRY, TREAPTA_LABEL, treaptaLook, unavailableReason, type GlobalEntry, type HeightStep, type PlanetEntry, type PlanetKind, type PlanetLabel, type Registry, type Tier, type Treapta } from './resolve';
import type { Lang } from '../types';
// A height step whose licence switch is off (3D-GloBFP) is not listed for the visitor (core/licence-switches.json)
import { heightStepLicensed } from '../licence-switches';

export type PlanetWhy = 'planet-not-served' | 'outside-coverage' | 'global-not-cut' | 'no-global';

export type PlanetResolution =
  | { layer: string; source: 'planet'; treapta: Exclude<Treapta, 'mapped'>; label: PlanetLabel; reduced: boolean; license: string; tier: Tier; url: string; kind: PlanetKind;
      via: 'basemap' | 'source'; credit: string; name: string; set: string; citation: string; sourceUrl?: string; sourceLayer?: string; version?: string; maxzoom: number; tileSize?: 256 | 512;
      resolution: PlanetEntry['resolution']; heights?: HeightStep[]; minzoom?: number; perSource?: string[];
      /** A better set that exists for this layer but is not served yet (named on the layer, never drawn). */
      pending: PlanetEntry | null }
  | { layer: string; source: 'unavailable'; treapta: null; license: null; tier: null; url: null; why: PlanetWhy; candidate: PlanetEntry | GlobalEntry | null; reason: Record<Lang, string> };

export interface PlanetOpts { registry?: Registry;
  /** The base a relative planet url is joined to; default: the build's VITE_GLOBAL_BASE, else the registry's `planetBase`. */
  planetBase?: string;
  /** The base map's planet mirror, as in the per-place cascade. */
  planetUrl?: string;
  /** The point, for an entry that names its `bounds`. */
  at?: { lat: number; lon: number } }

/** The kinds a planet source may have: what MapLibre source it becomes and what its url must look like. Adding a kind
 *  (say a WMTS behind `raster-xyz`) is one row here and one entry in the registry; nothing else changes. */
export const PLANET_KINDS: Record<PlanetKind, { placeKind: string | null; url: RegExp; what: string }> = {
  pmtiles: { placeKind: 'pmtiles', url: /\.pmtiles$/, what: 'one vector PMTiles file' },
  'pmtiles-raster': { placeKind: 'pmtiles-raster', url: /\.pmtiles$/, what: 'one raster PMTiles file' },
  'raster-xyz': { placeKind: 'raster', url: /\{z\}.*\{x\}.*\{y\}|\{z\}.*\{y\}.*\{x\}/, what: 'raster tiles by z / x / y (a tile server or a WMTS in the web mercator grid)' },
  'raster-dem': { placeKind: 'raster-dem', url: /\{z\}.*\{x\}.*\{y\}/, what: 'elevation tiles by z / x / y' },
  basemap: { placeKind: null, url: /^https:/, what: 'a layer of the base map: the style draws it, no module does' },
  // The H3 figures (core/h3-figures.ts) read it by range requests at a click; no map source, nothing is drawn from it
  'h3-pmtiles': { placeKind: null, url: /\.pmtiles$/, what: 'one PMTiles file of H3 cells with figures (tile payload H3A1)' },
};

/** The base of the planet files, always ending in "/": the caller's override, else the build's VITE_GLOBAL_BASE (staging
 *  builds point it at the staging data host, so staging never reads production), else the registry's `planetBase` (the
 *  production data host, the default of every build that sets nothing). A blank value counts as not set. */
export function planetBase(registry: Registry = GLOBAL_REGISTRY, override?: string, env: Record<string, unknown> = import.meta.env): string {
  const fromEnv = typeof env.VITE_GLOBAL_BASE === 'string' ? env.VITE_GLOBAL_BASE : undefined;
  const pick = [override, fromEnv, registry.planetBase].find((v) => typeof v === 'string' && v.trim()) ?? '';
  const b = pick.trim();
  return b && !b.endsWith('/') ? `${b}/` : b;
}

/** The url of a planet entry: absolute as written (the base map through its mirror when one is given), else joined to the base. */
export function planetUrl(e: PlanetEntry, opts: PlanetOpts = {}, env?: Record<string, unknown>): string | null {
  if (!e.url) return null;
  if (opts.planetUrl && e.kind === 'basemap') return opts.planetUrl;
  if (/^https?:/.test(e.url)) return e.url;
  // an entry with its own base is read from that host in every build (one copy, prod): neither the registry's base nor a staging override applies
  if (e.base) return planetBase(undefined, e.base, env) + e.url.replace(/^\//, '');
  const base = planetBase(opts.registry, opts.planetBase, env);
  return base ? base + e.url.replace(/^\//, '') : null;
}

const inside = (b: [number, number, number, number], at: { lat: number; lon: number }) => at.lon >= b[0] && at.lon <= b[2] && at.lat >= b[1] && at.lat <= b[3];

/** The reason on a missing planet layer, in both languages. */
export function planetReason(why: PlanetWhy, candidate: PlanetEntry | GlobalEntry | null, noGlobal?: Record<Lang, string>): Record<Lang, string> {
  if (why === 'planet-not-served' && candidate) return {
    en: `Data unavailable: the planet-wide layer is not served yet (${candidate.name}, ${candidate.license})`,
    ro: `Date indisponibile: stratul pentru toată planeta nu e servit încă (${candidate.name}, ${candidate.license})`,
  };
  if (why === 'outside-coverage' && candidate) return {
    en: `No data here: this point is outside the coverage of the set (${candidate.name}, ${candidate.license})`,
    ro: `Fără date aici: punctul e în afara acoperirii setului (${candidate.name}, ${candidate.license})`,
  };
  return unavailableReason(why === 'global-not-cut' ? 'global-not-cut' : 'no-global', why === 'global-not-cut' ? (candidate as GlobalEntry | null) : null, noGlobal);
}

const reducedOf = (e: PlanetEntry) => e.label === 'global-reduced' || e.label === 'modeled-reduced';

/** The planet cascade for one layer: the first served entry that covers the point, else missing with the reason. */
export function resolvePlanetLayer(layer: string, opts: PlanetOpts = {}): PlanetResolution {
  const registry = opts.registry ?? GLOBAL_REGISTRY;
  const entry = registry.layers[layer];
  const list = entry?.planet ?? [];
  const missing = (why: PlanetWhy, candidate: PlanetEntry | GlobalEntry | null): PlanetResolution => ({ layer, source: 'unavailable', treapta: null, license: null, tier: null, url: null, why, candidate, reason: planetReason(why, candidate, entry?.why) });
  let outside: PlanetEntry | null = null;
  for (const e of list) {
    if (!e.served) continue;
    const url = planetUrl(e, { ...opts, registry });
    if (!url) continue;
    if (e.bounds && opts.at && !inside(e.bounds, opts.at)) { outside ??= e; continue; }
    const pending = list.find((x) => !x.served && list.indexOf(x) < list.indexOf(e)) ?? null;
    return { layer, source: 'planet', treapta: e.treapta, label: e.label, reduced: reducedOf(e), license: e.license, tier: e.tier, url, kind: e.kind, via: e.kind === 'basemap' ? 'basemap' : 'source',
      credit: e.credit, name: e.name, set: e.set, citation: e.citation, ...(e.sourceUrl ? { sourceUrl: e.sourceUrl } : {}), ...(e.sourceLayer ? { sourceLayer: e.sourceLayer } : {}), ...(e.version ? { version: e.version } : {}), maxzoom: e.maxzoom,
      ...(e.tileSize ? { tileSize: e.tileSize } : {}), ...(e.minzoom !== undefined ? { minzoom: e.minzoom } : {}), ...(e.perSource ? { perSource: e.perSource } : {}), resolution: e.resolution, ...(e.heights ? { heights: e.heights.filter((h) => heightStepLicensed(h.id)) } : {}), pending };
  }
  if (outside) return missing('outside-coverage', outside);
  if (list.length) return missing('planet-not-served', list[0]);
  // No planet entry: a set cut per place only (the canopy) is "not cut for this place yet"; else there is no global set.
  const g = entry?.global ?? null;
  return g ? missing('global-not-cut', g) : missing('no-global', null);
}

/** Every layer of the registry for a bare point, in registry order: shown or missing, none left out. */
export function resolvePlanet(opts: PlanetOpts = {}): PlanetResolution[] {
  return Object.keys((opts.registry ?? GLOBAL_REGISTRY).layers).map((k) => resolvePlanetLayer(k, opts));
}

// ---- M6: the words and the look of a planet layer ----

const REDUCED: Record<Lang, string> = { en: 'shown at reduced resolution', ro: 'afișat la rezoluție redusă' };
/** The label of a planet layer: its step, and "shown at reduced resolution" when the tiles are coarser than the source. */
export const PLANET_LABEL: Record<PlanetLabel, Record<Lang, string>> = {
  global: TREAPTA_LABEL.global,
  modeled: TREAPTA_LABEL.modeled,
  'global-reduced': { en: `${TREAPTA_LABEL.global.en}, ${REDUCED.en}`, ro: `${TREAPTA_LABEL.global.ro}, ${REDUCED.ro}` },
  'modeled-reduced': { en: `${TREAPTA_LABEL.modeled.en}, ${REDUCED.en}`, ro: `${TREAPTA_LABEL.modeled.ro}, ${REDUCED.ro}` },
};
export const MISSING_LABEL: Record<Lang, string> = { en: 'Missing', ro: 'Lipsă' };

/** "source 10 m, shown at about 150 m at the equator" (a grid shown coarser; the z10 pixel is 153 m at the equator and smaller
 *  on the ground toward the poles, so the figure is the honest upper bound), "source 100 m" (a grid as it is), or the source's own words. */
export function resolutionText(res: PlanetEntry['resolution'], lang: Lang): string {
  const { sourceM, shownM } = res;
  if (sourceM !== null && shownM !== null && shownM > sourceM) return lang === 'ro' ? `sursa ${res.source.ro}, afișat la aproximativ ${shownM} m la ecuator` : `source ${res.source.en}, shown at about ${shownM} m at the equator`;
  return lang === 'ro' ? `sursa: ${res.source.ro}` : `source: ${res.source.en}`;
}

/** The look of a planet layer: the step's look (treaptaLook), never a new token; a missing layer is not drawn. */
export const planetLook = (r: PlanetResolution) => treaptaLook(r.treapta);

/** One line for the layer row, the sheet or the legend:
 *  "Global, shown at reduced resolution: ESA WorldCover 10 m (CC BY 4.0, tier A); source 10 m, shown at about 150 m at the equator". */
export function planetLine(r: PlanetResolution, lang: Lang): string {
  if (r.source === 'unavailable') return r.reason[lang];
  const lvl = lang === 'ro' ? `nivel ${r.tier}` : `tier ${r.tier}`;
  const via = r.via === 'basemap' ? (lang === 'ro' ? ', desenat de harta de bază' : ', drawn by the base map') : '';
  return `${PLANET_LABEL[r.label][lang]}: ${r.name} (${r.license}, ${lvl})${via}; ${resolutionText(r.resolution, lang)}`;
}

/** "Not served yet: Overture Maps buildings (...)": the better set named on a layer that shows its fallback. */
export function pendingLine(r: PlanetResolution, lang: Lang): string | null {
  if (r.source !== 'planet' || !r.pending) return null;
  return lang === 'ro' ? `Încă neservit: ${r.pending.name} (${r.pending.license})` : `Not served yet: ${r.pending.name} (${r.pending.license})`;
}

/** The building height order as lines, each with its source, licence and level; the last says the unknown height. */
export function heightLines(steps: HeightStep[] | undefined, lang: Lang): string[] {
  return (steps ?? []).map((s, i) => {
    const src = s.name && s.license ? `${s.name} (${s.license}${s.tier ? (lang === 'ro' ? `, nivel ${s.tier}` : `, tier ${s.tier}`) : ''}): ` : '';
    return `${i + 1}. ${src}${s.label[lang]}`;
  });
}

export type PlanetState = 'shown' | 'reduced' | 'missing';
export interface PlanetRow { layer: string; title: string; state: PlanetState; tag: string; line: string; pending: string | null; heights: string[];
  /** Set on a missing layer, for ui/NoData: the reason, and the set that was looked for when there is one. */
  why: string | null; looked: string | null;
  citation: string | null; license: string | null; tier: Tier | null; sourceUrl: string | null; k: number; dash: [number, number] | null }

/** The rows a list of layers shows for a bare point: every layer, its state as a word, its source, licence and level,
 *  both resolutions, and the reason when it is missing (never a silent gap). */
export function planetRows(all: PlanetResolution[], lang: Lang, registry: Registry = GLOBAL_REGISTRY): PlanetRow[] {
  return all.map((r) => {
    const title = registry.layers[r.layer]?.title?.[lang] ?? r.layer;
    const look = planetLook(r);
    if (r.source === 'unavailable') {
      const looked = r.candidate ? `${r.candidate.name} (${r.candidate.license})` : null;
      return { layer: r.layer, title, state: 'missing', tag: MISSING_LABEL[lang], line: r.reason[lang], pending: null, heights: [], why: r.reason[lang], looked, citation: null, license: null, tier: null, sourceUrl: null, ...look };
    }
    return { layer: r.layer, title, state: r.reduced ? 'reduced' : 'shown', tag: PLANET_LABEL[r.label][lang], line: planetLine(r, lang), pending: pendingLine(r, lang), heights: heightLines(r.heights, lang),
      why: null, looked: null, citation: r.citation, license: r.license, tier: r.tier, sourceUrl: r.sourceUrl ?? null, ...look };
  });
}

/** The credits of what is shown: one row per citation (the exact text), with the label said, as the cartouche does. */
export function planetCredits(all: PlanetResolution[], lang: Lang): { source: string; license: string; tier: Tier; url: string | null; details?: string[] }[] {
  const seen = new Set<string>();
  const out: { source: string; license: string; tier: Tier; url: string | null; details?: string[] }[] = [];
  for (const r of all) {
    if (r.source !== 'planet' || seen.has(r.citation)) continue;
    seen.add(r.citation);
    out.push({ source: `${r.citation} (${PLANET_LABEL[r.label][lang]})`, license: r.license, tier: r.tier, url: r.sourceUrl ?? null, ...(r.perSource ? { details: r.perSource } : {}) });
  }
  return out;
}

/** What a planet entry is missing, as words (empty = complete). The registry test fails on any of these. */
export function planetEntryProblems(e: Partial<PlanetEntry>): string[] {
  const bad: string[] = [];
  const text = (v: unknown) => typeof v === 'string' && v.trim().length > 0;
  if (!e.label || !(e.label in PLANET_LABEL)) bad.push('label');
  if (!text(e.license)) bad.push('licence');
  if (!text(e.citation)) bad.push('citation');
  if (!e.tier || !['A', 'B', 'C', 'D'].includes(e.tier)) bad.push('tier');
  if (!text(e.name)) bad.push('name');
  if (!text(e.credit) || !text(e.set)) bad.push('set / credit');
  if (e.treapta !== 'global' && e.treapta !== 'modeled') bad.push('step');
  else if (e.label && e.label in PLANET_LABEL && !e.label.startsWith(e.treapta)) bad.push('label does not match the step');
  if (!e.kind || !(e.kind in PLANET_KINDS)) bad.push('kind');
  else if (!text(e.url) || !PLANET_KINDS[e.kind].url.test(e.url as string)) bad.push('url does not fit the kind');
  if (typeof e.maxzoom !== 'number' || !Number.isInteger(e.maxzoom) || e.maxzoom < 0 || e.maxzoom > 22) bad.push('maxzoom');
  const res = e.resolution;
  if (!res || !text(res.source?.en) || !text(res.source?.ro) || res.sourceM === undefined || res.shownM === undefined) bad.push('resolution');
  else if (e.label && e.label in PLANET_LABEL) {
    const coarser = res.sourceM !== null && res.shownM !== null && res.shownM > res.sourceM;
    if (coarser !== (e.label === 'global-reduced' || e.label === 'modeled-reduced')) bad.push('label does not match the resolutions');
  }
  if (typeof e.served !== 'boolean') bad.push('served');
  if (e.served && e.verify) bad.push('served while something is still to verify');
  for (const [i, h] of (e.heights ?? []).entries()) {
    const last = i === (e.heights ?? []).length - 1;
    if (!text(h.label?.en) || !text(h.label?.ro)) bad.push(`height step ${h.id}: label`);
    if (last ? typeof h.meters !== 'number' : !text(h.license) || !text(h.citation) || !h.tier) bad.push(`height step ${h.id}: ${last ? 'the unknown height' : 'licence, citation or tier'}`);
  }
  return bad;
}

/** The words round the list of layers and the credits of a bare point (ui/PlanetLayers.tsx). */
export const PLANET_TEXT: Record<Lang, { layers: string; credits: string; source: string; licence: string; tier: string; heights: string }> = {
  en: { layers: 'Layers at this point: shown, shown at reduced resolution, or missing', credits: 'Sources of the layers shown', source: 'Source', licence: 'License', tier: 'tier', heights: 'Where a building height comes from, in order' },
  ro: { layers: 'Straturile în acest punct: afișate, afișate la rezoluție redusă sau lipsă', credits: 'Sursele straturilor afișate', source: 'Sursa', licence: 'Licența', tier: 'nivel', heights: 'De unde vine înălțimea unei clădiri, în ordine' },
};
