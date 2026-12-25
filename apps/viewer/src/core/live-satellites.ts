// G3, live satellites (GLOBAL-VIEW F2): CelesTrak two-line elements through the proxy (edge/live-proxy, cached for the
// 2 hours CelesTrak asks for), SGP4 in the browser (satellite.js, MIT). A position is a PROPAGATED ESTIMATE from the
// elements, never a measurement: the source says kind 'estimated'. The positions are a pure function of the elements
// and the clock, so a recorded snapshot (the elements + the clock) plays the same in an export; an export never calls
// the proxy. Elements more than three days from the moment would place a satellite wrongly: it is left out (null over wrong).
import { degreesLat, degreesLong, eciToGeodetic, gstime, propagate, twoline2satrec } from 'satellite.js';
import type { LiveSource, Snapshot, GlobeView } from './live-source';

export const SAT_MAX_DAYS = 3;
/** Where the proxy lives (a URL, not a key). Unset: the layer says "no data" rather than asking CelesTrak directly. */
export const LIVE_PROXY_URL: string = (import.meta.env.VITE_LIVE_PROXY_URL as string | undefined) ?? '';

export type SatGroup = 'iss' | 'earth-obs' | 'gnss';
/** The caps per layer: the curated set (ISS, Sentinel, Landsat) and a few of each navigation constellation. */
export const SAT_CAPS: Record<SatGroup, number> = { iss: 1, 'earth-obs': 10, gnss: 8 };
const GNSS_SETS = ['gps-ops', 'galileo'] as const;
// CelesTrak current-data page, https://celestrak.org/NORAD/elements/: GROUP `stations` (the ISS),
// `resource` (Weather & Earth Resources), `gps-ops`, `galileo`. gp.php's CATNR takes one integer, so the proxy asks by
// group and the page keeps the catalog numbers it wants. Numbers as CelesTrak's `resource` group lists them:
export const ISS_CATNR = 25544;
/** Sentinel-2A 40697, 2B 42063, 2C 60989, Sentinel-3A 41335, 3B 43437, Sentinel-5P 42969, Landsat 8 39084, Landsat 9 49260. */
export const EARTH_OBS_CATNR = [40697, 42063, 60989, 41335, 43437, 42969, 39084, 49260];
const GNSS_PER_SET = SAT_CAPS.gnss / GNSS_SETS.length;

export interface SatElements { id: number; name: string; group: SatGroup; line1: string; line2: string; epoch: Date }
export interface SatPos extends SatElements { lat: number; lng: number; altKm: number }

/** "NAME\n1 ...\n2 ..." blocks (CelesTrak's tle format) as [name, line1, line2]; anything else is skipped. */
export function parseTle(text: string): [string, string, string][] {
  const lines = text.split(/\r?\n/).map((l) => l.trimEnd()).filter(Boolean);
  const out: [string, string, string][] = [];
  for (let i = 0; i + 2 < lines.length; i++) {
    if (lines[i + 1].startsWith('1 ') && lines[i + 2].startsWith('2 ') && !lines[i].startsWith('1 ') && !lines[i].startsWith('2 ')) { out.push([lines[i].trim(), lines[i + 1], lines[i + 2]]); i += 2; }
  }
  return out;
}

export function toElements(tle: [string, string, string][], group: (name: string, id: number) => SatGroup): SatElements[] {
  const out: SatElements[] = [];
  for (const [name, line1, line2] of tle) {
    try {
      const rec = twoline2satrec(line1, line2);
      out.push({ id: Number(line1.slice(2, 7)), name, group: group(name, Number(line1.slice(2, 7))), line1, line2, epoch: new Date((rec.jdsatepoch - 2440587.5) * 86400000) });
    } catch { /* an unreadable set is skipped */ }
  }
  return out;
}

/** Evenly spaced picks (a fixed rule: the same list gives the same picks). */
export function spread<T>(a: T[], n: number): T[] {
  if (a.length <= n) return a;
  return Array.from({ length: n }, (_, i) => a[Math.floor((i * a.length) / n)]);
}

/** SGP4 for one element set at a moment: TEME position in km and the geodetic point under it; null when it fails or the elements are too old. */
export function propagateTle(line1: string, line2: string, when: Date, maxDays = SAT_MAX_DAYS): { eci: { x: number; y: number; z: number }; lat: number; lng: number; altKm: number } | null {
  let rec;
  try { rec = twoline2satrec(line1, line2); } catch { return null; }
  const epoch = (rec.jdsatepoch - 2440587.5) * 86400000;
  if (Math.abs(when.getTime() - epoch) > maxDays * 86400000) return null;
  const pv = propagate(rec, when);
  if (!pv || typeof pv.position !== 'object') return null;
  const g = eciToGeodetic(pv.position, gstime(when));
  if (![pv.position.x, pv.position.y, pv.position.z, g.latitude, g.longitude, g.height].every(Number.isFinite)) return null;
  return { eci: pv.position, lat: degreesLat(g.latitude), lng: degreesLong(g.longitude), altKm: g.height };
}

/** How many satellites a zoom shows: the whole curated set from afar, fewer as the view closes in (the ISS and the imaging satellites first). */
export const lodCap = (zoom: number): number => (zoom < 3 ? SAT_CAPS.iss + SAT_CAPS['earth-obs'] + SAT_CAPS.gnss : zoom < 6 ? 12 : 6);
const PRIORITY: SatGroup[] = ['iss', 'earth-obs', 'gnss'];

/** The positions of the elements at a clock, deterministic, the priority groups first, capped by the zoom; the ones with stale elements are left out. */
export function satPositions(items: SatElements[], when: Date, zoom = 0): SatPos[] {
  const ranked = [...items].sort((a, b) => PRIORITY.indexOf(a.group) - PRIORITY.indexOf(b.group) || a.id - b.id);
  const out: SatPos[] = [];
  for (const s of ranked) {
    if (out.length >= lodCap(zoom)) break;
    const p = propagateTle(s.line1, s.line2, when);
    if (p) out.push({ ...s, lat: p.lat, lng: p.lng, altKm: p.altKm });
  }
  return out;
}

/** A recorded snapshot for a clip: the elements and the clock; playing it calls nothing and gives the same positions. */
export interface SatFixture { readAt: string; clock: string; items: { id: number; name: string; group: SatGroup; line1: string; line2: string }[] }
export const recordSatellites = (s: Snapshot<SatElements>, clock: Date): SatFixture => ({ readAt: s.readAt.toISOString(), clock: clock.toISOString(), items: s.items.map(({ id, name, group, line1, line2 }) => ({ id, name, group, line1, line2 })) });
export const playSatellites = (f: SatFixture, when = new Date(f.clock), zoom = 0): SatPos[] =>
  satPositions(toElements(f.items.map((i) => [i.name, i.line1, i.line2] as [string, string, string]), (_, id) => f.items.find((i) => i.id === id)!.group), when, zoom);

type Get = (url: string) => Promise<{ ok: boolean; status: number; text: () => Promise<string> }>;
export interface SatDeps { fetch?: Get; now?: () => Date; proxy?: string }

const credit = { text: 'Orbital data: CelesTrak', licence: 'CelesTrak, used with the maintainer\'s written permission', url: 'https://celestrak.org/', attribution: 'Orbital data: CelesTrak (positions propagated from the elements, estimated)' };

/** The tier is a single value here: A by the written permission. */
export const SATELLITES_TIER = 'A' as const;

/** G3: elements read through the proxy (4 requests: stations, resource, GPS, Galileo), capped per group. Null when nothing came. */
export function satellitesSource(deps: SatDeps = {}): LiveSource<SatElements> {
  return {
    id: 'satellites', kind: 'estimated', tier: SATELLITES_TIER, delivery: 'pull', access: 'proxy', refreshSeconds: 7200, credit,
    async read(_view: GlobeView, at: Date | null) {
      const base = deps.proxy ?? LIVE_PROXY_URL;
      if (!base) return null;
      const get = deps.fetch ?? ((u: string) => fetch(u) as unknown as ReturnType<Get>);
      const sets = ['stations', 'resource', ...GNSS_SETS];
      const got = await Promise.all(sets.map(async (set) => {
        try {
          const r = await get(`${base.replace(/\/$/, '')}/live/satellites?set=${set}`);
          return r.ok ? { set, tle: parseTle(await r.text()) } : null;
        } catch { return null; }
      }));
      const items: SatElements[] = [];
      for (const g of got) {
        if (!g) continue;
        if (g.set === 'stations') items.push(...toElements(g.tle, () => 'iss').filter((s) => s.id === ISS_CATNR));
        else if (g.set === 'resource') items.push(...spread(toElements(g.tle, () => 'earth-obs').filter((s) => EARTH_OBS_CATNR.includes(s.id)), SAT_CAPS['earth-obs']));
        else items.push(...spread(toElements(g.tle, () => 'gnss'), GNSS_PER_SET));
      }
      if (!items.length) return null;
      // Elements too far from the moment asked place nothing (null over wrong).
      const when = at ?? (deps.now ?? (() => new Date()))();
      const fresh = items.filter((s) => Math.abs(when.getTime() - s.epoch.getTime()) <= SAT_MAX_DAYS * 86400000);
      if (!fresh.length) return null;
      return { readAt: (deps.now ?? (() => new Date()))(), items: fresh, source: 'satellites' };
    },
  };
}
