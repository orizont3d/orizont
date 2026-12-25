// F4 of the global view: four current-positions layers read through the live proxy (edge/live-proxy), each a LiveSource.
//  G4 aircraft  adsb.lol, tier B until its maintainers confirm commercial use (ODbL 1.0). Docs https://www.adsb.lol/docs/open-data/api/
//               500 requests/day per IP without a key. The proxy samples six regions every 20 min.
//  G6 fires     NASA FIRMS, tier A (NASA Earth science data, Earthdata data use policy
//               https://www.earthdata.nasa.gov/learn/use-data/data-use-policy; acknowledgment asked on https://www.earthdata.nasa.gov/data/tools/firms).
//               Its API needs a free MAP_KEY: the key lives only in the Worker's secrets, never here (edge/live-proxy).
//  G9 air       Sensor.Community, tier B until its data terms are read on the source (the site footer links the Database Contents
//               License 1.0, https://opendatacommons.org/licenses/dbcl/1-0/ ; the API wiki https://github.com/opendata-stuttgart/meta/wiki/EN-APIs states none).
//  G5 ships     Fintraffic Digitraffic AIS, tier A (CC BY 4.0), Finland only, https://www.digitraffic.fi/en/support/instructions/ .
// What the page gets is already anonymous and small (the proxy drops identifiers, military / privacy-flagged aircraft,
// single sensors); nothing here keeps a history of an object. No past: a past moment answers null, never "now". No key
// here. A recorded snapshot (the points + the clock) is what an export plays; it never calls the proxy.
import type { GlobeView, LiveSource, ReadDeps, Snapshot } from './live-source';
import { LIVE_PROXY_URL } from './live-satellites';

export interface Aircraft { lat: number; lng: number; track: number | null; altFt: number | null }
export interface Fire { lat: number; lng: number; frp: number | null; conf: 'h' | 'n'; time: string }
export interface AirCell { lat: number; lng: number; pm25: number; n: number }
export interface Ship { lat: number; lng: number; cog: number | null; sog: number | null }

/** The most points a layer holds, whatever the proxy sent (the proxy caps too). */
export const FEED_CAPS = { aircraft: 900, fires: 2000, air: 4000, ships: 600 } as const;
/** The proxy's regions for aircraft (edge/live-proxy/src/sources.ts AIRCRAFT_CELLS). The sky is sampled, not covered. */
export const AIRCRAFT_CELL_IDS = ['europe', 'north-america-east', 'north-america-west', 'east-asia', 'middle-east-south-asia', 'oceania'] as const;
/** Digitraffic covers the Finnish waters only: a rectangle around them, used to say so in the table. */
export const FINLAND_BBOX: [number, number, number, number] = [19, 59, 32, 66];

const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const nul = (v: unknown): number | null => (finite(v) ? v : null);
const okLL = (lat: unknown, lng: unknown): lat is number => finite(lat) && finite(lng) && Math.abs(lat) <= 90 && Math.abs(lng as number) <= 180;
const rows = (raw: unknown): unknown[][] => {
  const p = (raw as { p?: unknown } | null)?.p;
  return Array.isArray(p) ? p.filter(Array.isArray) as unknown[][] : [];
};

/** Evenly spaced picks (a fixed rule: the same list gives the same picks). */
export function pick<T>(a: T[], n: number): T[] {
  if (a.length <= n) return a;
  return Array.from({ length: n }, (_, i) => a[Math.floor((i * a.length) / n)]);
}

export const toAircraft = (raw: unknown): Aircraft[] => rows(raw).flatMap((r) => (okLL(r[0], r[1]) ? [{ lat: r[0] as number, lng: r[1] as number, track: nul(r[2]), altFt: nul(r[3]) }] : []));
export const toFires = (raw: unknown): Fire[] => rows(raw).flatMap((r) => (okLL(r[0], r[1]) && (r[3] === 'h' || r[3] === 'n') && typeof r[4] === 'string' ? [{ lat: r[0] as number, lng: r[1] as number, frp: nul(r[2]), conf: r[3] as 'h' | 'n', time: r[4] as string }] : []));
export const toAir = (raw: unknown): AirCell[] => rows(raw).flatMap((r) => (okLL(r[0], r[1]) && finite(r[2]) && r[2] >= 0 && finite(r[3]) ? [{ lat: r[0] as number, lng: r[1] as number, pm25: r[2] as number, n: r[3] as number }] : []));
export const toShips = (raw: unknown): Ship[] => rows(raw).flatMap((r) => (okLL(r[0], r[1]) ? [{ lat: r[0] as number, lng: r[1] as number, cog: nul(r[2]), sog: nul(r[3]) }] : []));

/** How many objects a zoom draws (LOD): fewer from afar, never more than the cap. Fires keep the strongest first (the proxy sorts them). */
export const lodAircraft = (a: Aircraft[], zoom: number): Aircraft[] => pick(a, zoom < 3 ? 300 : zoom < 6 ? 600 : FEED_CAPS.aircraft);
export const lodShips = (a: Ship[], zoom: number): Ship[] => pick(a, zoom < 4 ? 200 : zoom < 7 ? 400 : FEED_CAPS.ships);
export const lodFires = (a: Fire[], zoom: number): Fire[] => a.slice(0, zoom < 3 ? 800 : FEED_CAPS.fires);

type Get = (url: string) => Promise<{ ok: boolean; status: number; json: () => Promise<unknown> }>;
export interface FeedDeps extends ReadDeps { fetch?: Get; proxy?: string }

async function readProxy(deps: FeedDeps, path: string): Promise<unknown | null> {
  const base = deps.proxy ?? LIVE_PROXY_URL;
  if (!base) return null; // no proxy configured: "no data", never a direct call
  const get = deps.fetch ?? ((u: string) => fetch(u) as unknown as ReturnType<Get>);
  try {
    const r = await get(`${base.replace(/\/$/, '')}/live/${path}`);
    return r.ok ? await r.json() : null;
  } catch { return null; }
}
const clock = (deps: FeedDeps) => (deps.now ?? (() => new Date()))();

/** G4. Null when no region answered; a region that answers with an empty sky is an answer. */
export function aircraftSource(deps: FeedDeps = {}): LiveSource<Aircraft> {
  return {
    id: 'aircraft', kind: 'measured', tier: 'B', delivery: 'pull', access: 'proxy', refreshSeconds: 1200,
    credit: { text: 'Aircraft: adsb.lol (current positions of a sample of regions, no identity, no history)', licence: 'ODbL 1.0; commercial use not yet confirmed by the maintainers', url: 'https://www.adsb.lol/',
      attribution: 'Contains information from adsb.lol, made available under the ODbL' },
    async read(_view: GlobeView, at: Date | null) {
      if (at) return null;
      const got = await Promise.all(AIRCRAFT_CELL_IDS.map((c) => readProxy(deps, `aircraft?cell=${c}`)));
      if (got.every((g) => g === null)) return null;
      const items = pick(got.flatMap((g) => (g ? toAircraft(g) : [])).sort((a, b) => a.lat - b.lat || a.lng - b.lng), FEED_CAPS.aircraft);
      return { readAt: clock(deps), items, source: 'aircraft' };
    },
  };
}

/** G6. */
export function firesSource(deps: FeedDeps = {}): LiveSource<Fire> {
  return {
    id: 'fires', kind: 'measured', tier: 'A', delivery: 'pull', access: 'proxy', refreshSeconds: 900,
    credit: { text: 'Active fires: NASA FIRMS (VIIRS hotspots of the past 24 h, detected hotspots, not confirmed fires)', licence: 'NASA Earthdata data use policy (open, acknowledgment asked)', url: 'https://www.earthdata.nasa.gov/data/tools/firms',
      attribution: "We acknowledge the use of data and/or imagery from NASA's Fire Information for Resource Management System (FIRMS)" },
    async read(_view: GlobeView, at: Date | null) {
      if (at) return null;
      const g = await readProxy(deps, 'fires?product=viirs');
      return g === null ? null : { readAt: clock(deps), items: toFires(g).slice(0, FEED_CAPS.fires), source: 'fires' };
    },
  };
}

/** G9. */
export function airSource(deps: FeedDeps = {}): LiveSource<AirCell> {
  return {
    id: 'air', kind: 'measured', tier: 'B', delivery: 'pull', access: 'proxy', refreshSeconds: 600,
    credit: { text: 'Air (PM2.5): Sensor.Community, citizen sensors, not official (median of the outdoor sensors in each 1 degree cell, three or more)', licence: 'Database Contents License 1.0 as linked by the source; data terms not yet confirmed on the source', url: 'https://sensor.community/',
      attribution: 'Air: Sensor.Community contributors (citizen sensors, not official)' },
    async read(_view: GlobeView, at: Date | null) {
      if (at) return null;
      const g = await readProxy(deps, 'air');
      return g === null ? null : { readAt: clock(deps), items: toAir(g).slice(0, FEED_CAPS.air), source: 'air' };
    },
  };
}

/** G5. Finland only: the layer says so in its credit and its table. */
export function shipsSource(deps: FeedDeps = {}): LiveSource<Ship> {
  return {
    id: 'ships', kind: 'measured', tier: 'A', delivery: 'pull', access: 'proxy', refreshSeconds: 60,
    credit: { text: 'Ships: Fintraffic / digitraffic.fi AIS, Finnish waters only (current positions, no names, no history)', licence: 'CC BY 4.0', url: 'https://www.digitraffic.fi/en/terms-of-service/',
      attribution: 'Source: Fintraffic / digitraffic.fi, license CC 4.0 BY (AIS, Finnish waters only)' },
    async read(_view: GlobeView, at: Date | null) {
      if (at) return null;
      const g = await readProxy(deps, 'ships');
      return g === null ? null : { readAt: clock(deps), items: toShips(g).slice(0, FEED_CAPS.ships), source: 'ships' };
    },
  };
}

/** A recorded snapshot for a clip: the points and when they were read; playing it calls nothing. */
export interface FeedFixture<T> { readAt: string; items: T[] }
export const recordFeed = <T>(s: Snapshot<T> | null): FeedFixture<T> | null => (s ? { readAt: s.readAt.toISOString(), items: s.items } : null);

/** PM2.5 against the WHO 2021 air quality guidelines for 24 h means (15 ug/m3; interim target 1 is 75), only to word the table. A 1 h value is not a 24 h mean: the words say "against", not "violates". */
export function pm25Band(v: number, lang: 'ro' | 'en'): string {
  const b = v <= 15 ? 0 : v <= 75 ? 1 : 2;
  return ({ en: ['at or under the WHO 24 h guideline (15)', 'above the WHO 24 h guideline (15)', 'above the WHO 24 h interim target 1 (75)'], ro: ['la sau sub ghidul OMS pe 24 h (15)', 'peste ghidul OMS pe 24 h (15)', 'peste ținta intermediară 1 OMS pe 24 h (75)'] } as const)[lang][b];
}
