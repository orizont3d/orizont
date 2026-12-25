// Public position: a point tied to a person (a citizen's observation, a report, a field record, a live position)
// leaves in PUBLIC only aggregated on H3 cells; a cell with fewer than K_MIN points is not shown at all (not shown
// as 0 either); a point newer than one hour is withheld (live positions show 1 h late). Inside a private project the
// collector and the team see the exact points: the one flag is the audience.
//
// Resolution 9: H3's mean edge is 174 m at res 9 (461 m at res 8, 66 m at res 10), the only level in the 100-200 m
// band; at Cluj-Napoca (46.77 N) a res 9 cell measures 199-207 m a side and 0.108 km2.
//
// Pure and deterministic: the clock is a parameter, no randomness (random jitter averages out over repeated samples),
// the cells come out sorted by id. Nulls never become 0: a point without a position is dropped and counted apart, a
// cell under K_MIN is absent (not a 0), a group under K_MIN inside a shown cell is null. The Python twin is
// privacy/public_position.py; both are checked against schemas/public-position.vectors.json.
import { cellToBoundary, cellToLatLng, getResolution, isValidCell, latLngToCell } from '../vendor/h3-js';
import { PUBLIC_POSITION } from './rule';

export { PUBLIC_POSITION, PUBLIC_POSITION_NOTE } from './rule';

/** The one flag: who looks. 'team' = the collector and the members of a private project (exact points). */
export type Audience = 'public' | 'team';

export interface PersonPoint { lng: number | null | undefined; lat: number | null | undefined; time?: string | null; group?: string | null; weight?: number | null }
export interface AggregateOptions {
  nowMs: number;
  /** A live layer (a tour, a phone): a point without a time is withheld, never assumed old. */
  live?: boolean;
  res?: number; kMin?: number; delayMs?: number;
  /** What K_MIN counts: the input points (default) or their summed weights (pre-counted grids, e.g. 311 cells). */
  kOn?: 'points' | 'weight';
}
export interface CellProps { h3: string; res: number; n: number; points: number; by?: Record<string, number | null>; aggregated: 'h3' }
export interface CellFeature { type: 'Feature'; id: string; geometry: { type: 'Polygon'; coordinates: [number, number][][] }; properties: CellProps }
export interface AggregateStats { input: number; noPosition: number; fresh: number; noTime: number; kept: number; cells: number; suppressedCells: number; suppressedPoints: number }
export interface Aggregated { type: 'FeatureCollection'; features: CellFeature[]; stats: AggregateStats }

const r6 = (x: number) => Math.round(x * 1e6) / 1e6;
const finite = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
const validPos = (p: PersonPoint) => finite(p.lng) && finite(p.lat) && Math.abs(p.lat) <= 90 && Math.abs(p.lng) <= 180;

/** True when the point must wait: newer than the delay, in the future, or (live) without a readable time. */
export function withheldForTime(time: string | null | undefined, nowMs: number, live: boolean, delayMs: number = PUBLIC_POSITION.delayMs): 'fresh' | 'no-time' | null {
  if (time == null || time === '') return live ? 'no-time' : null;
  const t = Date.parse(time);
  if (!Number.isFinite(t)) return live ? 'no-time' : null;
  return nowMs - t < delayMs ? 'fresh' : null;
}

export function cellRing(h3: string): [number, number][] {
  const ring = cellToBoundary(h3, true).map(([x, y]) => [r6(x), r6(y)] as [number, number]);
  const [a, b] = [ring[0], ring[ring.length - 1]];
  return a[0] === b[0] && a[1] === b[1] ? ring : [...ring, a];
}

export function aggregatePoints(points: readonly PersonPoint[], o: AggregateOptions): Aggregated {
  const res = o.res ?? PUBLIC_POSITION.res, kMin = o.kMin ?? PUBLIC_POSITION.kMin, delayMs = o.delayMs ?? PUBLIC_POSITION.delayMs;
  const stats: AggregateStats = { input: points.length, noPosition: 0, fresh: 0, noTime: 0, kept: 0, cells: 0, suppressedCells: 0, suppressedPoints: 0 };
  const cells = new Map<string, { n: number; points: number; by: Map<string, number> }>();
  for (const p of points) {
    if (!validPos(p)) { stats.noPosition++; continue; }
    const w = withheldForTime(p.time, o.nowMs, !!o.live, delayMs);
    if (w === 'fresh') { stats.fresh++; continue; }
    if (w === 'no-time') { stats.noTime++; continue; }
    const weight = p.weight == null ? 1 : finite(p.weight) && p.weight > 0 ? p.weight : 0;
    if (weight === 0) { stats.noPosition++; continue; } // a weight that is not a positive count says nothing: dropped, never a 0
    stats.kept++;
    const id = latLngToCell(p.lat as number, p.lng as number, res);
    const c = cells.get(id) ?? { n: 0, points: 0, by: new Map<string, number>() };
    c.n += weight; c.points += 1;
    if (p.group != null && p.group !== '') c.by.set(p.group, (c.by.get(p.group) ?? 0) + weight);
    cells.set(id, c);
  }
  const features: CellFeature[] = [];
  for (const id of [...cells.keys()].sort()) {
    const c = cells.get(id)!;
    const k = o.kOn === 'weight' ? c.n : c.points;
    if (k < kMin) { stats.suppressedCells++; stats.suppressedPoints += c.points; continue; }
    const props: CellProps = { h3: id, res, n: c.n, points: c.points, aggregated: 'h3' };
    if (c.by.size) props.by = Object.fromEntries([...c.by.keys()].sort().map((g) => [g, c.by.get(g)! >= kMin ? c.by.get(g)! : null]));
    features.push({ type: 'Feature', id, geometry: { type: 'Polygon', coordinates: [cellRing(id)] }, properties: props });
  }
  stats.cells = features.length;
  return { type: 'FeatureCollection', features, stats };
}

// ---- already aggregated layers: only the K_MIN rule remains -------------------------

interface AnyFeature { type?: string; id?: unknown; geometry?: { type?: string; coordinates?: unknown } | null; properties?: Record<string, unknown> | null }
interface AnyCollection { type?: string; features?: AnyFeature[]; [k: string]: unknown }

/** A layer already on H3 cells (or on their centres): the features whose count is under K_MIN, or not a number, go. */
export function publicCells<T extends AnyCollection>(fc: T, o: { countKey?: string; kMin?: number } = {}): T {
  const key = o.countKey ?? 'n', kMin = o.kMin ?? PUBLIC_POSITION.kMin;
  return { ...fc, features: (fc.features ?? []).filter((f) => { const n = f.properties?.[key]; return finite(n) && n >= kMin; }) };
}

// ---- which layers are tied to people ----------------------------------------------------------------------------------

/** Property names that tie a feature to a person (field records, GBIF, reports). */
export const PERSON_KEYS = ['_author', '_collected_at', 'author', 'recordedBy', 'observer', 'collector', 'reporter', 'user', 'userId', 'user_id'] as const;
export const isPersonFeature = (f: AnyFeature) => !!f.properties && PERSON_KEYS.some((k) => f.properties![k] != null);

export type PublicMode =
  | { mode: 'cells'; countKey: string }                                 // already on H3 cells: K_MIN only
  | { mode: 'points'; weightKey?: string; kOn?: 'points' | 'weight'; timeKey?: string; live?: boolean } // to aggregate
  | { mode: 'withhold'; why: string }                                   // cannot be made public here (tiles)
  | { mode: 'exempt'; why: string };                                    // tied to a person who chose to publish it

/** The built files of a place that carry person-linked positions, by file name (data/<place>/<file>). The Python twin
 *  holds the same table (privacy/public_position.py PERSON_LINKED); a test keeps them equal. */
export const PERSON_LINKED: Record<string, PublicMode> = {
  'species-hex.geojson': { mode: 'cells', countKey: 'n' },
  'species-hex-a.geojson': { mode: 'cells', countKey: 'n' },
  'species-trees-a.geojson': { mode: 'cells', countKey: 'n' },
  'species-ebird.geojson': { mode: 'points', weightKey: 'n', kOn: 'points' },
  'noise-reports.geojsonl': { mode: 'points', weightKey: 'n', kOn: 'weight' },
  'noise-reports.pmtiles': { mode: 'withhold', why: 'vector tiles of 311 report cells: publish the H3 version built from noise-reports.geojsonl' },
  'ride.gpx': { mode: 'exempt', why: "the author's own track, published by her" },
};

function pointsOf(fc: AnyCollection, m: Extract<PublicMode, { mode: 'points' }>): PersonPoint[] {
  const out: PersonPoint[] = [];
  for (const f of fc.features ?? []) {
    const g = f.geometry;
    const c = g?.type === 'Point' && Array.isArray(g.coordinates) ? g.coordinates as unknown[] : null;
    const props = f.properties ?? {};
    const time = m.timeKey ? props[m.timeKey] : props._collected_at ?? props.time ?? null;
    out.push({ lng: c ? c[0] as number : null, lat: c ? c[1] as number : null, time: typeof time === 'string' ? time : null,
      weight: m.weightKey ? (props[m.weightKey] as number | null) ?? null : null });
  }
  return out;
}

/** One layer as the audience may see it. 'team' gets it untouched; 'public' gets cells or nothing. */
export function publicLayer(name: string, fc: AnyCollection, audience: Audience, nowMs: number): AnyCollection {
  if (audience === 'team') return fc;
  const m = PERSON_LINKED[name];
  if (!m || m.mode === 'exempt') return fc;
  if (m.mode === 'cells') return publicCells(fc, { countKey: m.countKey });
  if (m.mode === 'withhold') return { type: 'FeatureCollection', features: [], withheld: m.why };
  const agg = aggregatePoints(pointsOf(fc, m), { nowMs, live: m.live, kOn: m.kOn });
  return { type: 'FeatureCollection', features: agg.features as unknown as AnyFeature[] };
}

// ---- a project shared by link or public (accounts /p/<id>, the ?shared= page) -----------------------------------------

const isCollection = (v: unknown): v is AnyCollection => !!v && typeof v === 'object' && (v as AnyCollection).type === 'FeatureCollection' && Array.isArray((v as AnyCollection).features);

/** A layer of a project document is person-linked when it says so (`personLinked: true`), comes from field collection
 *  (`kind` / `source` 'field'), or holds a feature with a person key. */
export function isPersonLayer(layer: unknown): boolean {
  if (!layer || typeof layer !== 'object') return false;
  const l = layer as Record<string, unknown>;
  if (l.personLinked === true || l.kind === 'field' || l.source === 'field' || (l.source as { kind?: unknown } | undefined)?.kind === 'field') return true;
  const walk = (v: unknown, depth: number): boolean => {
    if (depth > 4 || !v || typeof v !== 'object') return false;
    if (isCollection(v)) return v.features!.some(isPersonFeature);
    return Object.values(v as Record<string, unknown>).some((x) => walk(x, depth + 1));
  };
  return walk(l, 0);
}

/** Every inline FeatureCollection of a person-linked layer becomes H3 cells (K_MIN, 1 h); annotations and steps that are
 *  themselves person-linked are dropped. The rest of the document is returned as it was (a new object, input untouched). */
export function publicProjectDocument<T>(doc: T, nowMs: number, audience: Audience = 'public'): T {
  if (audience === 'team' || !doc || typeof doc !== 'object') return doc;
  const d = doc as Record<string, unknown>;
  const replace = (v: unknown, depth: number): unknown => {
    if (depth > 6 || !v || typeof v !== 'object') return v;
    if (isCollection(v)) {
      const live = (v as { live?: unknown }).live === true;
      const agg = aggregatePoints(pointsOf(v, { mode: 'points', live }), { nowMs, live });
      return { type: 'FeatureCollection', features: agg.features, aggregated: 'h3' };
    }
    if (Array.isArray(v)) return v.map((x) => replace(x, depth + 1));
    return Object.fromEntries(Object.entries(v as Record<string, unknown>).map(([k, x]) => [k, replace(x, depth + 1)]));
  };
  const out: Record<string, unknown> = { ...d };
  if (Array.isArray(d.layers)) out.layers = d.layers.map((l) => (isPersonLayer(l) ? replace(l, 0) : l));
  for (const key of ['annotations', 'steps'] as const) if (Array.isArray(d[key])) out[key] = (d[key] as unknown[]).filter((a) => !isPersonLayer(a));
  return out as T;
}

// ---- the guard: what a public output may not contain ------------------------------------------------------------------

const near = (a: number, b: number) => Math.abs(a - b) < 1e-5; // ~1 m

/** The problems of a would-be public layer: a person-linked feature at point precision, or a cell under K_MIN. A Point
 *  is allowed only as the centre of a valid H3 cell of resolution 9 or coarser named by its `id` / `h3`. */
export function guardProblems(name: string, fc: AnyCollection, personLinked: boolean = !!PERSON_LINKED[name] && PERSON_LINKED[name].mode !== 'exempt', kMin: number = PUBLIC_POSITION.kMin): string[] {
  const out: string[] = [];
  if (PERSON_LINKED[name]?.mode === 'exempt') return out;
  if ((PERSON_LINKED[name]?.mode === 'withhold')) return [`${name}: person-linked tiles cannot be public`];
  (fc.features ?? []).forEach((f, i) => {
    const linked = personLinked || isPersonFeature(f);
    if (!linked) return;
    const p = f.properties ?? {};
    const n = p.n ?? p.count;
    if (!finite(n) || n < kMin) out.push(`${name}#${i}: person-linked feature with a count under ${kMin} (${String(n)})`);
    const g = f.geometry;
    if (!g) return;
    if (g.type === 'Point' || g.type === 'MultiPoint' || g.type === 'LineString' || g.type === 'MultiLineString') {
      const id = String(p.h3 ?? p.id ?? '');
      const c = g.coordinates as number[];
      const ok = g.type === 'Point' && isValidCell(id) && getResolution(id) <= PUBLIC_POSITION.res
        && (() => { const [lat, lng] = cellToLatLng(id); return near(lat, c[1]) && near(lng, c[0]); })();
      if (!ok) out.push(`${name}#${i}: person-linked ${g.type} at point precision`);
    } else {
      const id = String(p.h3 ?? p.id ?? '');
      if (!(isValidCell(id) && getResolution(id) <= PUBLIC_POSITION.res)) out.push(`${name}#${i}: person-linked ${g.type} that is not an H3 cell of resolution ${PUBLIC_POSITION.res} or coarser`);
    }
  });
  return out;
}
