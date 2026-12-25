// One cascade for every layer of a place, local -> GLOBAL -> data unavailable. The place's own file wins where it
// holds data; otherwise the global set behind the layer (the registry, global-registry.json) when it is served as
// tiles today; otherwise the layer is unavailable and says why, on the layer ("global layer not yet served" or "no
// global set"). Never a silent gap, never an invented value (null over wrong). The global set is the base everywhere:
// a layer the place does not declare still resolves to its global copy. The step of the result (treapta: mapped /
// global / modeled) is kept apart from the source level (tier A-D) and is what the look, the legend, the sheet and the
// figures say. Pure: the manifest and the absent list are given. Prior art: Cesium ion (World Terrain / OSM Buildings
// as the default, own data replaces it), Esri Living Atlas (a sheet per layer: source, date, licence), Overture /
// Google Open Buildings / Microsoft footprints (a global set that fills where OSM is thin, each feature keeping its
// source). Ours shows the step on the map and in the figures.
import REGISTRY from './global-registry.json';
import { fmtNum, type Manifest } from '@orizont3d/data/manifest';
import { emptyLayer } from '../layer-data';
import { UNCERTAINTY } from '../uncertainty';
import type { Lang } from '../types';

export type Treapta = 'mapped' | 'global' | 'modeled';
export type Tier = 'A' | 'B' | 'C' | 'D';
export type Why = 'global-not-served' | 'global-not-cut' | 'global-not-public' | 'no-global' | 'absent';

export interface GlobalEntry { name: string; credit: string; license: string; tier: Tier; treapta: Exclude<Treapta, 'mapped'>; url: string | null; sourceLayer?: string; served: boolean; via?: 'basemap' | 'source'; note?: Record<Lang, string>;
  /** Of `places`, the ones whose cut is on the public data host. Only published places go public. Missing = every
   *  cut place is public. */
  public?: string[];
  /** A set cut to some places' boxes only (never the planet): `url` holds `{place}`, served only for these ids. */
  places?: string[]; kind?: 'pmtiles' | 'pmtiles-raster'; version?: string;
  /** The set's folder in data/_global, and its exact citation and page, copied from data/_global/manifest.json. */
  set?: string; citation?: string; sourceUrl?: string;
  /** Place id -> the day its cut was built from the source (data/_global/manifest.json `built`). A licence that asks
   *  for an access date (the canopy: "Accessed DAY MONTH YEAR") gets it from here; a place missing says no date (null
   *  over wrong). */
  accessed?: Record<string, string> }
/** Resolved only by ./planet.ts; the per-place cascade below never reads it. `kind` is pluggable (PLANET_KINDS there).
 */
export type PlanetKind = 'pmtiles' | 'pmtiles-raster' | 'raster-xyz' | 'raster-dem' | 'basemap' | 'h3-pmtiles';
export type PlanetLabel = 'global' | 'modeled' | 'global-reduced' | 'modeled-reduced';
/** One step of the building height order (OSM tags, then Urban Atlas, then 3D-GloBFP, then the unknown height). */
export interface HeightStep { id: string; name?: string; license?: string; tier?: Tier; treapta?: Treapta; citation?: string; sourceUrl?: string; /** Only on the last step: the height drawn when none is known, m. */ meters?: number; label: Record<Lang, string> }
export interface PlanetEntry { set: string; name: string; credit: string; license: string; tier: Tier; treapta: Exclude<Treapta, 'mapped'>; label: PlanetLabel; kind: PlanetKind;
  /** Absolute, or relative to the registry's `planetBase` (`_global/<set>/planet.pmtiles`); `{z}/{x}/{y}` for raster-xyz and raster-dem. */
  url: string; sourceLayer?: string; served: boolean; maxzoom: number; tileSize?: 256 | 512;
  /** The source's own resolution in words, and both in meters when the set is a grid (null = not a grid, or not known). */
  resolution: { source: Record<Lang, string>; sourceM: number | null; shownM: number | null };
  citation: string; sourceUrl?: string; version?: string;
  /** Where the set has data, [west, south, east, north]; missing = everywhere it was cut. */
  bounds?: [number, number, number, number];
  /** The host this ONE copy is read from, whatever the build's base (VITE_GLOBAL_BASE, `planetBase`): the Overture
   *  buildings file is 181 GB and lives once on the prod data host; a staging build reads it from there, read-only.
   *  Always ends in "/". */
  base?: string;
  /** The first map zoom the set is drawn at (a dense city's tiles are megabytes: not fetched below it). */
  minzoom?: number;
  /** The credit lines of each source of the set, as the licence file lists them (tools/catalog/global-data/attribution.json). */
  perSource?: string[];
  /** What must be read again before `served` may become true (a test refuses served + verify). */
  verify?: string; heights?: HeightStep[] }
export interface RegistryLayer { global: GlobalEntry | null; why?: Record<Lang, string>; planet?: PlanetEntry[]; title?: Record<Lang, string> }
export interface Registry { layers: Record<string, RegistryLayer>; planetBase?: string }

export type Resolution =
  | { layer: string; source: 'local'; treapta: 'mapped'; license: string | null; tier: Tier | null; url: string; credit: string | null }
  | { layer: string; source: 'global'; treapta: Exclude<Treapta, 'mapped'>; license: string; tier: Tier; url: string; credit: string; name: string; sourceLayer?: string; via: 'basemap' | 'source' }
  | { layer: string; source: 'unavailable'; treapta: null; license: null; tier: null; url: null; why: Why; candidate: GlobalEntry | null; reason: Record<Lang, string> };

/** What the resolver reads of a place: its sources in place.json order and their credits (licence, level). */
export interface PlaceLike { id: string; sources: Record<string, { url: string; credit?: string } | undefined>; credits?: Record<string, { license?: string; tier?: string } | undefined> }
/** check-data's list (tools/check-data/absent.json `absent`): place -> source -> reason. */
export type AbsentList = Record<string, Record<string, string>>;

export const GLOBAL_REGISTRY = REGISTRY as unknown as Registry;

const TIERS = new Set(['A', 'B', 'C', 'D']);
const tierOf = (t: unknown): Tier | null => (typeof t === 'string' && TIERS.has(t) ? (t as Tier) : null);

/** The reason on an unavailable layer, in both languages. */
export function unavailableReason(why: Why, candidate: GlobalEntry | null, noGlobal?: Record<Lang, string>, absentText?: string): Record<Lang, string> {
  if (why === 'global-not-served' && candidate) return {
    en: `Data unavailable: global layer not yet served (${candidate.name}, ${candidate.license})`,
    ro: `Date indisponibile: stratul global nu e servit încă (${candidate.name}, ${candidate.license})`,
  };
  if (why === 'global-not-cut' && candidate) return {
    en: `Data unavailable: the global layer is not cut for this place yet (${candidate.name}, ${candidate.license})`,
    ro: `Date indisponibile: stratul global nu e decupat încă pentru acest loc (${candidate.name}, ${candidate.license})`,
  };
  if (why === 'global-not-public' && candidate) return {
    en: `Data unavailable: the global layer is cut for this place but not published yet (${candidate.name}, ${candidate.license})`,
    ro: `Date indisponibile: stratul global e decupat pentru acest loc, dar nu e publicat încă (${candidate.name}, ${candidate.license})`,
  };
  if (why === 'absent' && absentText) return { en: `Data unavailable: ${absentText}`, ro: `Date indisponibile: ${absentText}` };
  return {
    en: `Data unavailable: ${noGlobal?.en ?? 'no local file and no global set for this layer'}`,
    ro: `Date indisponibile: ${noGlobal?.ro ?? 'nici fișier local, nici set global pentru acest strat'}`,
  };
}

/** Does the place's own file hold data for the layer? Declared in place.json, not knowingly absent, and not marked
 *  empty by the pipeline's manifest. While the manifest loads (null) a declared layer counts as local, as before; a
 *  remote url (an API, the terrain tiles) is the place's own choice and counts as local. */
function localHolds(place: PlaceLike, layer: string, manifest: Manifest | null | undefined, absent?: AbsentList): boolean {
  const s = place.sources[layer];
  if (!s || typeof s.url !== 'string' || !s.url) return false;
  if (absent?.[place.id]?.[layer]) return false;
  if (/^https?:/.test(s.url)) return true;
  return !emptyLayer(manifest, layer);
}

/** The one cascade: local -> global -> unavailable, for one layer of one place. */
/** The url of a served global entry for a place: the planet mirror for OpenFreeMap, `{place}` filled for a set cut per
 *  place, and its leading `data/` swapped for `globalBase` (the R2 copy, a variable, never written here). */
export function globalUrl(g: GlobalEntry, placeId: string, opts: { planetUrl?: string; globalBase?: string; local?: boolean } = {}): string | null {
  if (!g.url) return null;
  if (opts.planetUrl && /tiles\.openfreemap\.org\/planet/.test(g.url)) return opts.planetUrl;
  let url = g.url;
  if (url.includes('{place}')) {
    if (!g.places?.includes(placeId)) return null;
    if (!opts.local && g.public && !g.public.includes(placeId)) return null;
    url = url.replace('{place}', placeId);
  }
  if (opts.globalBase && url.startsWith('data/')) url = opts.globalBase.replace(/\/?$/, '/') + url.slice('data/'.length);
  return url;
}

/** `local`: read the per-place cuts from the local data/_global (the pipeline's machine, the dev build): every cut
 *  place is served. Default: the public data host, where only the `public` places of a cut set are. */
export interface CascadeOpts { absent?: AbsentList; registry?: Registry; planetUrl?: string; globalBase?: string; local?: boolean }

export function resolveLayer(place: PlaceLike, layer: string, manifest: Manifest | null | undefined, opts: CascadeOpts = {}): Resolution {
  const registry = opts.registry ?? GLOBAL_REGISTRY;
  const s = place.sources[layer];
  if (s && localHolds(place, layer, manifest, opts.absent)) {
    const c = s.credit ? place.credits?.[s.credit] : undefined;
    return { layer, source: 'local', treapta: 'mapped', license: c?.license ?? null, tier: tierOf(c?.tier), url: s.url, credit: s.credit ?? null };
  }
  const entry = registry.layers[layer];
  const g = entry?.global ?? null;
  const url = g && g.served ? globalUrl(g, place.id, opts) : null;
  if (g && url) {
    return { layer, source: 'global', treapta: g.treapta, license: g.license, tier: g.tier, url, credit: g.credit, name: g.name, sourceLayer: g.sourceLayer, via: g.via ?? 'source' };
  }
  const absentText = opts.absent?.[place.id]?.[layer];
  const why: Why = g ? (g.served && g.places ? (g.places.includes(place.id) ? 'global-not-public' : 'global-not-cut') : 'global-not-served') : absentText && !entry ? 'absent' : 'no-global';
  return { layer, source: 'unavailable', treapta: null, license: null, tier: null, url: null, why, candidate: g, reason: unavailableReason(why, g, entry?.why, absentText) };
}

/** Every layer of a place in place.json order, then the served global layers it does not declare (the global set is
 *  active by default everywhere). */
export function resolvePlace(place: PlaceLike, manifest: Manifest | null | undefined, opts: CascadeOpts = {}): Resolution[] {
  const registry = opts.registry ?? GLOBAL_REGISTRY;
  const own = Object.keys(place.sources);
  const extra = Object.entries(registry.layers).filter(([k, v]) => !own.includes(k) && v.global?.served && (!v.global.places || (v.global.places.includes(place.id) && (opts.local || !v.global.public || v.global.public.includes(place.id))))).map(([k]) => k);
  return [...own, ...extra].map((k) => resolveLayer(place, k, manifest, opts));
}

/** A module's step: the weakest of its required layers (unavailable > modeled > global > mapped). */
export function resolveModule(mod: { requires: string[] }, place: PlaceLike, manifest: Manifest | null | undefined, opts: CascadeOpts = {}): { worst: Resolution | null; all: Resolution[] } {
  const all = mod.requires.map((r) => resolveLayer(place, r, manifest, opts));
  const rank = (r: Resolution) => (r.source === 'unavailable' ? 3 : r.treapta === 'modeled' ? 2 : r.treapta === 'global' ? 1 : 0);
  const worst = all.reduce<Resolution | null>((w, r) => (!w || rank(r) > rank(w) ? r : w), null);
  return { worst, all };
}

/** Split offered modules by the cascade: `local` (as before), `global` (no local data, its global copy served: the
 *  base map draws it, the row says so), `unavailable` (with the reason). Nothing changes for a place with its data. */
export function splitByCascade<M extends { id: string; requires: string[] }>(offered: M[], place: PlaceLike, manifest: Manifest | null | undefined, opts: CascadeOpts = {}): { local: M[]; global: { module: M; res: Resolution }[]; unavailable: { module: M; res: Extract<Resolution, { source: 'unavailable' }> }[] } {
  const local: M[] = [], global: { module: M; res: Resolution }[] = [], unavailable: { module: M; res: Extract<Resolution, { source: 'unavailable' }> }[] = [];
  for (const m of offered) {
    const { worst } = resolveModule(m, place, manifest, opts);
    if (!worst || worst.source === 'local') local.push(m);
    else if (worst.source === 'unavailable') unavailable.push({ module: m, res: worst });
    else global.push({ module: m, res: worst });
  }
  return { local, global, unavailable };
}

/** The step's words for the legend, the sheet and the layer row. */
export const TREAPTA_LABEL: Record<Treapta, Record<Lang, string>> = {
  mapped: { en: 'Mapped', ro: 'Cartat' },
  global: { en: 'Global', ro: 'Global' },
  modeled: { en: 'Global, modeled', ro: 'Global, modelat' },
};

/** One line for the sheet / legend: "Global, modeled: Meta / WRI canopy height 1 m (CC BY 4.0, tier A)". */
export function treaptaLine(r: Resolution, lang: Lang): string {
  if (r.source === 'unavailable') return r.reason[lang];
  const label = TREAPTA_LABEL[r.treapta][lang];
  if (r.source === 'local') return lang === 'ro' ? `${label}: fișierele locului` : `${label}: the place's own files`;
  const lvl = lang === 'ro' ? `nivel ${r.tier}` : `tier ${r.tier}`;
  const via = r.via === 'basemap' ? (lang === 'ro' ? ', desenat de harta de bază' : ', drawn by the base map') : '';
  return `${label}: ${r.name} (${r.license}, ${lvl})${via}`;
}

/** The look of a step, only through the existing certainty tokens (core/uncertainty.ts): opacity scaled, a dashed line
 *  for a model (the convention of map/model-streams.ts). The data colors are never touched; mapped stays as it is. */
export function treaptaLook(t: Treapta | null): { k: number; dash: [number, number] | null } {
  if (t === 'modeled') return { k: UNCERTAINTY.estimated, dash: [2, 1.5] };
  if (t === 'global') return { k: UNCERTAINTY.B, dash: null };
  return { k: 1, dash: null };
}

/** Figures: a total is never summed across steps without saying so. Each step's part kept apart, nulls left out of
 *  the sums and counted (null over wrong); `total` is null when nothing is known. */
export interface StepPart { treapta: Treapta; value: number | null | undefined }
export function splitFigures(parts: StepPart[]): { mapped: number | null; global: number | null; modeled: number | null; total: number | null; unknown: number } {
  const out = { mapped: null as number | null, global: null as number | null, modeled: null as number | null, total: null as number | null, unknown: 0 };
  for (const p of parts) {
    if (typeof p.value !== 'number' || !Number.isFinite(p.value)) { out.unknown++; continue; }
    out[p.treapta] = (out[p.treapta] ?? 0) + p.value;
    out.total = (out.total ?? 0) + p.value;
  }
  return out;
}

/** "1 234 mapped + 560 global, modeled" (the total only beside its parts, never alone when mixed). */
export function figuresText(f: ReturnType<typeof splitFigures>, lang: Lang, fmt: (v: number) => string = (v) => fmtNum(v, lang)): string {
  const parts = (['mapped', 'global', 'modeled'] as const).filter((k) => f[k] !== null).map((k) => `${fmt(f[k] as number)} ${TREAPTA_LABEL[k][lang].toLowerCase()}`);
  if (!parts.length) return lang === 'ro' ? 'necunoscut' : 'unknown';
  if (parts.length === 1) return parts[0];
  return `${parts.join(' + ')} (total ${fmt(f.total as number)})`;
}
