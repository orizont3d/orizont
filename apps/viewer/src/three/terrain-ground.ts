// The ground under the objects a Three layer stands on the terrain.
// - A ground is known (a number) or not yet (null): without DEM data at the point the object is not drawn, rather than
//   drawn at 0 under the terrain (null over wrong); it appears once the tile is in.
// - A layer reads its grounds again when the terrain's tiles change (a `sourcedata` of the terrain's source, a new
//   terrain) and while some ground is unknown; with nothing changed a read costs nothing.
// - The export waits, before it draws a frame, until every object in view has its ground (map/exporter.ts), so a hidden
//   object never pops in on a later frame of the clip.
import { LngLat } from 'maplibre-gl';

/** What the ground reads need of a map (MapLibre's Map has all of it; a test's map only part). */
export interface GroundMap {
  queryTerrainElevation?: (ll: [number, number]) => number | null;
  terrain?: { hasElevationForLngLat?: (ll: LngLat, transform: never) => boolean } | null;
  /** Before MapLibre 6.13 the map held its transform; since then the camera does (map/map-transform.ts). */
  transform?: unknown;
  _camera?: { transform?: unknown };
}

/** The ground at a point, in the map's metres (with the exaggeration): 0 on a map without terrain, null while the
 *  terrain has no DEM data there (MapLibre then answers 0, which is not the ground). */
export function groundAt(m: GroundMap, lng: number, lat: number): number | null {
  const h = m.queryTerrainElevation?.([lng, lat]);
  if (h === null || h === undefined || !Number.isFinite(h)) return 0;
  const t = m.terrain;
  // The DEM test needs the transform the map draws with; without one the test is skipped and a 0 passes as ground.
  const tr = m._camera?.transform ?? m.transform;
  if (t && typeof t.hasElevationForLngLat === 'function' && tr && !t.hasElevationForLngLat(new LngLat(lng, lat), tr as never)) return null;
  return h;
}

type Listener = (e?: unknown) => void;
interface WatchMap { getTerrain?: () => { source?: string } | null; on: (type: string, f: Listener) => unknown; off: (type: string, f: Listener) => unknown }

/** Counts the changes of the terrain's tiles on a map: a layer reads its grounds again only when the count moved. */
export class TerrainRevision {
  value = 0;
  private map?: WatchMap;
  private onData = (e?: unknown) => {
    const ev = e as { sourceId?: string; tile?: unknown; isSourceLoaded?: boolean } | undefined;
    const src = this.map?.getTerrain?.()?.source;
    if (src && ev?.sourceId === src && (ev.tile || ev.isSourceLoaded)) this.value++;
  };
  private onTerrain = () => { this.value++; };
  watch(m: WatchMap) { this.map = m; m.on('sourcedata', this.onData); m.on('terrain', this.onTerrain); }
  unwatch() { this.map?.off('sourcedata', this.onData); this.map?.off('terrain', this.onTerrain); this.map = undefined; }
}

/** One read of the grounds: the objects whose ground is due (all of them when the terrain changed, else only the
 *  unknown ones) get `groundAt` again. Returns whether any ground changed. Pure but for the map's reads. */
export function readGrounds(m: GroundMap, objs: { lng: number; lat: number; ground: number | null }[], all: boolean, eps = 0.05): boolean {
  let changed = false;
  for (const o of objs) {
    if (!all && o.ground !== null) continue;
    const g = groundAt(m, o.lng, o.lat);
    if (g === null ? o.ground !== null : o.ground === null || Math.abs(g - o.ground) > eps) { o.ground = g; changed = true; }
  }
  return changed;
}

/** Whether every object in view has its ground (an object out of view may wait). */
export function groundsKnown(objs: readonly { lng: number; lat: number; ground: number | null }[], inView: (lng: number, lat: number) => boolean): boolean {
  return objs.every((o) => o.ground !== null || !inView(o.lng, o.lat));
}

/** A mounted object layer the export asks before each frame: `refresh` once per frame (a read that depends on the view),
 *  then `ready` (its grounds read again if due) until true. */
export interface GroundUser { refresh?: () => void; ready: () => boolean }
const users = new WeakMap<object, Set<GroundUser>>();
export function groundsLive(m: object, u: GroundUser) { let s = users.get(m); if (!s) { s = new Set(); users.set(m, s); } s.add(u); }
export function groundsGone(m: object, u: GroundUser) { users.get(m)?.delete(u); }
export const groundsRefresh = (m: object) => { for (const u of users.get(m) ?? []) u.refresh?.(); };
/** True when every mounted layer on `m` has the ground of every object in view (true with none mounted). */
export const groundsReady = (m: object) => [...(users.get(m) ?? [])].every((u) => u.ready());

/** Seconds an export frame waits for the grounds of what is in view, once its tiles are in (the terrain's included). */
export const GROUND_WAIT_S = 3;

/** An export frame's wait for the grounds: refreshes once, then polls `ready` until true or `seconds` passed. Resolves
 *  true when ready, false when it gave up (the frame goes on; the caller says so). */
export async function waitGrounds(m: object, kick: () => void, seconds = GROUND_WAIT_S, pollMs = 50): Promise<boolean> {
  groundsRefresh(m);
  const t0 = Date.now();
  while (!groundsReady(m)) {
    if (Date.now() - t0 >= seconds * 1000) return false;
    kick();
    await new Promise((r) => setTimeout(r, pollMs));
  }
  return true;
}
