// The contract of a live source (GLOBAL-VIEW F1, spec 4.1): what every online service the page reads has to say about
// itself (id, who it is, licence, tier A-D, kind, the least often it may be read) and what a read gives back: a
// snapshot with the time it was read, or null, which means "no data". A failure is never covered by an older answer
// without its time (core/live-status.ts keeps the last answer and the last failure). The commercial profile never
// gets a source of tier B or D (core/profile.ts). No key lives here: a keyed source goes through the proxy (F2).
import { markLive, type LiveId } from './live-status';
import type { Profile, Tier } from './profile';
import { quakeUrl, toQuakes, type Quake } from './quakes';
import { readArcgis } from './arcgis';
import { satellitesSource } from './live-satellites';
import { windSource } from './wind';
import { aircraftSource, airSource, firesSource, shipsSource } from './live-feeds';
import type { Feature, FeatureCollection } from 'geojson';
import { PUBLIC } from './public-build';

export type LiveKind = 'measured' | 'estimated' | 'scenario';

export interface GlobeView { bbox: [number, number, number, number] }

export interface Snapshot<T> { readAt: Date; items: T[]; source: LiveId }

export interface LiveCredit {
  /** The credit in words: "Earthquakes: USGS". */
  text: string;
  licence: string;
  url: string;
  /** The line the map's attribution control shows while the source is drawn. */
  attribution: string;
}

export interface LiveSource<T = unknown> {
  id: LiveId;
  /** What tells two sources of one id apart (an ArcGIS layer's URL); the credit's URL by default. */
  key?: string;
  kind: LiveKind;
  tier: Tier;
  credit: LiveCredit;
  access: 'direct' | 'proxy' | 'on-demand';
  /** The least number of seconds between two reads (the source's policy, never more often). */
  refreshSeconds: number;
  /** Reads only what the globe shows. */
  bbox?: boolean;
  /** 'pull': this code reads it. 'tiles': the map pulls its tiles and reports each answer to live-status. */
  delivery: 'pull' | 'tiles';
  /** null = no data (the service did not answer or answered nothing usable). Only for delivery 'pull'. */
  read?(view: GlobeView, at: Date | null): Promise<Snapshot<T> | null>;
}

const credit = (text: string, licence: string, url: string, attribution = text): LiveCredit => ({ text, licence, url, attribution });

/** One value for every GIBS layer of ours. A non-NASA third-party layer served through GIBS keeps its own licence and
 * is checked per layer; it does not take this tier. */
export const GIBS_TIER: Tier = 'A';
export const GIBS_ACKNOWLEDGMENT = "NASA Global Imagery Browse Services (GIBS), part of NASA's Earth Science Data and Information System (ESDIS)";

export const NIGHT_LIGHTS_ATTRIBUTION = 'Night lights: NASA Black Marble (GIBS)';

type Fetch = (url: string, init?: { signal?: AbortSignal }) => Promise<{ ok: boolean; status: number; json: () => Promise<unknown> }>;
export interface ReadDeps { fetch?: Fetch; now?: () => Date }

/** G2, the USGS feed: now = the past day, a past moment = the 30 days before it. Null when it does not answer. */
export function quakesSource(deps: ReadDeps = {}): LiveSource<Quake> {
  return {
    id: 'quakes', kind: 'measured', tier: 'A', delivery: 'pull', access: 'direct', refreshSeconds: 300,
    credit: credit('Earthquakes: USGS Earthquake Hazards Program', 'US government, public domain', 'https://earthquake.usgs.gov/'),
    async read(_view, at) {
      const get = deps.fetch ?? (fetch as unknown as Fetch);
      try {
        const r = await get(quakeUrl(at));
        if (!r.ok) return null;
        const d = await r.json() as { features?: Parameters<typeof toQuakes>[0] };
        return { readAt: (deps.now ?? (() => new Date()))(), items: toQuakes(d.features ?? [], at), source: 'quakes' };
      } catch { return null; }
    },
  };
}

/** A layer published in ArcGIS, read live for a box. The tier is the layer's own (its credit in the place file). */
export function arcgisSource(o: { url: string; credit: LiveCredit; tier: Tier; outFields?: string[]; shape?: (fc: FeatureCollection) => FeatureCollection }, deps: ReadDeps & { timeoutMs?: number } = {}): LiveSource<Feature> {
  return {
    id: 'arcgis', key: o.url, kind: 'measured', tier: o.tier, delivery: 'pull', access: 'direct', refreshSeconds: 60, bbox: true,
    credit: o.credit,
    async read(view) {
      try {
        const fc = await readArcgis(o.url, view.bbox, { outFields: o.outFields }, { fetch: deps.fetch, timeoutMs: deps.timeoutMs });
        return { readAt: (deps.now ?? (() => new Date()))(), items: (o.shape ? o.shape(fc) : fc).features, source: 'arcgis' };
      } catch { return null; }
    },
  };
}

/** The sources the map reads as tiles: the basemap, the terrain, G1 the globe's night lights. */
const TILE_SOURCES: LiveSource[] = [
  { id: 'basemap', kind: 'measured', tier: 'A', delivery: 'tiles', access: 'direct', refreshSeconds: 0, bbox: true,
    credit: credit('Map data: OpenStreetMap contributors, tiles by OpenFreeMap', 'ODbL 1.0', 'https://openfreemap.org/') },
  { id: 'terrain', kind: 'measured', tier: 'A', delivery: 'tiles', access: 'direct', refreshSeconds: 0, bbox: true,
    credit: credit('Terrain tiles: AWS Open Data', 'Open data, with attribution', 'https://registry.opendata.aws/terrain-tiles/') },
  { id: 'night-lights', kind: 'measured', tier: GIBS_TIER, delivery: 'tiles', access: 'direct', refreshSeconds: 0, bbox: true,
    credit: credit(`Night lights: NASA Black Marble, ${GIBS_ACKNOWLEDGMENT}`, 'NASA Earthdata data use policy (open, citation encouraged)', 'https://www.earthdata.nasa.gov/learn/use-data/data-use-policy', NIGHT_LIGHTS_ATTRIBUTION) },
  // G10: the last complete day of MODIS Terra true color (core/daily-imagery.ts).
  { id: 'daily-imagery', kind: 'measured', tier: GIBS_TIER, delivery: 'tiles', access: 'direct', refreshSeconds: 0, bbox: true,
    credit: credit(`Daily imagery: NASA MODIS Terra, ${GIBS_ACKNOWLEDGMENT}`, 'NASA Earthdata data use policy (open, citation encouraged)', 'https://www.earthdata.nasa.gov/learn/use-data/data-use-policy', `Daily imagery: NASA MODIS Terra via ${GIBS_ACKNOWLEDGMENT}`) },
];

/** Every live source of the app, by id (arcgis: the contract's default form; each layer builds its own with arcgisSource). */
export const LIVE_SOURCES: LiveSource[] = [
  ...TILE_SOURCES,
  quakesSource() as LiveSource,
  satellitesSource() as LiveSource,
  // the public build leaves the wind out at build time too (HELD_FROM_PUBLIC below): PUBLIC is a constant there, so
  // the bundler drops this entry and, with it, the Open-Meteo address of the wind
  ...(PUBLIC ? [] : [windSource() as LiveSource]),
  aircraftSource() as LiveSource,
  firesSource() as LiveSource,
  airSource() as LiveSource,
  shipsSource() as LiveSource,
  { id: 'arcgis', kind: 'measured', tier: 'D', delivery: 'pull', access: 'direct', refreshSeconds: 60, bbox: true,
    credit: credit('Public ArcGIS layers: the publisher named on each layer', 'Per layer (the place file says it)', 'https://developers.arcgis.com/rest/') },
];

export const liveSource = (id: LiveId): LiveSource | undefined => LIVE_SOURCES.find((s) => s.id === id);

/** 30 points of a weather model, 30 degrees apart, drawn as long lines read as a few threads, not as the wind. The
 *  public build has no wind layer at all: no switch, no request to Open-Meteo, no credit. It comes back to the public
 *  app with the real field of moving particles, after launch. */
/** CelesTrak does not answer the proxy from Cloudflare at all (no reply in 15 s, while the same request from elsewhere
 *  answers in under a second), so the layer could only say "no data". It comes back with the two-hourly copy made
 *  outside Cloudflare. */
export const HELD_FROM_PUBLIC: readonly LiveId[] = ['wind', 'satellites'];

/** The commercial profile gets open (A) and proprietary-API (C) sources only; the public one gets all. The public build
 *  (`publicBuild`) leaves out the sources held from it (HELD_FROM_PUBLIC), whatever the profile. */
export function liveSourcesFor(profile: Profile, all: LiveSource[] = LIVE_SOURCES, publicBuild: boolean = PUBLIC): LiveSource[] {
  const offered = publicBuild ? all.filter((s) => !HELD_FROM_PUBLIC.includes(s.id)) : all;
  return profile === 'public' ? offered : offered.filter((s) => s.tier === 'A' || s.tier === 'C');
}

/** Whether the page asks for the global view (`?global=1`): nothing new shows without it. */
export const globalViewOn = (search: string): boolean => new URLSearchParams(search).get('global') === '1';

const last = new Map<string, { at: number; snap: Snapshot<unknown> | null }>();

/**
 * One read through the contract: it respects the source's minimum refresh (inside it, the last answer is returned
 * WITH its own readAt, never as a new one; a failure inside it is not retried either), tells live-status the result, and answers null when there is no data.
 * A null never falls back on an older snapshot.
 */
export async function readLive<T>(s: LiveSource<T>, view: GlobeView, at: Date | null, now: () => Date = () => new Date()): Promise<Snapshot<T> | null> {
  if (!s.read) return null;
  const key = `${s.id}|${s.key ?? s.credit.url}|${view.bbox.join(',')}|${at ? at.toISOString() : 'live'}`;
  const t = now().getTime();
  const hit = last.get(key);
  if (hit && t - hit.at < s.refreshSeconds * 1000) return hit.snap as Snapshot<T>;
  const snap = await s.read(view, at);
  markLive(s.id, snap !== null, now());
  last.set(key, { at: t, snap });
  return snap;
}

/** For tests: forget the refresh memory. */
export const resetLiveReads = () => last.clear();
