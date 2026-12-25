// What MapView asks of the view: the part of the screen that sees the ground, the diorama of the view (its square and
// the buildings in it) and whether each active module's data has loaded.
import type { Map as MLMap } from 'maplibre-gl';
import type { OdModule } from '../core/module';
import { finestFeatures, linesOf, polygonsOf } from '../core/tiles';
import { vectorSource } from './streets';
import { footprintsIn, viewSquare, type Footprint } from '../core/diorama-view';

/** The screen box that sees the ground: from the first row (top down) whose middle lands within GROUND_QUERY_METRES of
 *  the view's centre, to the bottom. The whole screen when the view is flat enough. */
const GROUND_QUERY_METRES = 6000;
export function groundBox(m: MLMap): [[number, number], [number, number]] {
  const c = m.getContainer();
  const w = c.clientWidth, h = c.clientHeight;
  const whole: [[number, number], [number, number]] = [[0, 0], [w, h]];
  if (m.getPitch() < 50) return whole;
  const centre = m.getCenter();
  for (let i = 0; i <= 20; i++) {
    const y = (h * i) / 20;
    const p = m.unproject([w / 2, y]);
    if (Number.isFinite(p.lng) && Number.isFinite(p.lat) && centre.distanceTo(p) < GROUND_QUERY_METRES) return [[0, y], [w, h]];
  }
  return [[0, h / 2], [w, h]];
}

/** The diorama of the view: a square on the view's centre, at most `maxKm` wide, and the buildings in it. */
export function dioramaOfView(m: MLMap, placeId: string, maxKm: number) {
  const c = m.getCenter(), b = m.getBounds();
  const km = Math.min((b.getEast() - b.getWest()) * 111.32 * Math.cos((c.lat * Math.PI) / 180), (b.getNorth() - b.getSouth()) * 110.574);
  const box = viewSquare(c.lng, c.lat, km, maxKm);
  const key = `${placeId}/buildings`;
  const list: Footprint[] = [];
  if (m.getSource(key)) for (const f of finestFeatures(m, key, 'buildings')) {
    const polys = polygonsOf(f.geometry);
    const h = typeof f.properties?.h === 'number' ? (f.properties.h as number) : null;
    for (const poly of polys) list.push({ id: String(f.properties?.id ?? f.id ?? ''), h, ring: poly[0] as [number, number][] });
  }
  return { box, buildings: footprintsIn(box, list), strata: strataIn(m, placeId, box), ground: groundIn(m, box) };
}

/** The ground's own features in the square from the basemap (the floating island's top): water and green
 *  areas as rings, the streets as lines with their class; capped, so a dense centre stays light. */
export interface Ground { water: [number, number][][]; green: [number, number][][]; /** Each green's class (park, wood, grass...), parallel to `green`. */ greenClass: string[]; roads: { line: [number, number][]; cls: string }[] }
/** The cause was the cap. The roads were taken in the
 *  tiles' order, which runs region by region, until 4,000: in a 2560 x 1440 frame the southern tiles filled it and the
 *  north (over the Someș, the railway) got none. Every feature on screen is taken first, then a cap as an even pick
 *  over the whole list. Pure. */
export const GROUND_CAP = { roads: 24000, water: 1500, green: 3000 };
export function evenPick<T>(items: T[], cap: number): T[] {
  if (items.length <= cap) return items;
  const k = items.length / cap, out: T[] = [];
  for (let i = 0; i < cap; i++) out.push(items[Math.floor(i * k)]);
  return out;
}
export function groundIn(m: MLMap, box: [number, number, number, number]): Ground {
  const src = vectorSource(m);
  const out: Ground = { water: [], green: [], greenClass: [], roads: [] };
  if (!src) return out;
  const touches = (pts: number[][]) => pts.some(([x, y]) => x >= box[0] && x <= box[2] && y >= box[1] && y <= box[3]);
  const GREEN = new Set(['grass', 'wood', 'forest', 'park', 'meadow', 'garden', 'cemetery', 'scrub', 'farmland']);
  for (const f of finestFeatures(m, src, 'water')) for (const p of polygonsOf(f.geometry)) if (touches(p[0] as number[][])) out.water.push(p[0] as [number, number][]);
  for (const layer of ['park', 'landcover', 'landuse']) {
    for (const f of finestFeatures(m, src, layer)) {
      if (layer !== 'park' && !GREEN.has(String(f.properties?.class ?? ''))) continue;
      for (const p of polygonsOf(f.geometry)) if (touches(p[0] as number[][])) { out.green.push(p[0] as [number, number][]); out.greenClass.push(layer === 'park' ? 'park' : String(f.properties?.class ?? '')); }
    }
  }
  for (const f of finestFeatures(m, src, 'transportation')) {
    const cls = String(f.properties?.class ?? '');
    if (f.properties?.brunnel === 'tunnel' || cls === 'rail' || cls === 'transit') continue;
    for (const l of linesOf(f.geometry)) if (touches(l as number[][])) out.roads.push({ line: l as [number, number][], cls });
  }
  out.roads = evenPick(out.roads, GROUND_CAP.roads); out.water = evenPick(out.water, GROUND_CAP.water);
  const g = evenPick(out.green.map((r, i) => ({ r, c: out.greenClass[i] })), GROUND_CAP.green); out.green = g.map((x) => x.r); out.greenClass = g.map((x) => x.c);
  return out;
}

/** The geological units' colours in the square, most features first; none when the geology layer is not loaded (the
 *  underside then stays in earth tones, said so). */
function strataIn(m: MLMap, placeId: string, box: [number, number, number, number]): string[] {
  const key = `${placeId}/geology`;
  if (!m.getSource(key)) return [];
  const count = new Map<string, number>();
  for (const f of finestFeatures(m, key, 'geology')) {
    const c = f.properties?.color;
    if (typeof c !== 'string') continue;
    const ring = polygonsOf(f.geometry)[0]?.[0] as [number, number][] | undefined;
    if (!ring?.some(([x, y]) => x >= box[0] && x <= box[2] && y >= box[1] && y <= box[3])) continue;
    count.set(c, (count.get(c) ?? 0) + 1);
  }
  return [...count.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([c]) => c);
}

/** For each active module, its first source: not added yet, loading, or loaded. */
export function loadingStatus(m: MLMap, placeId: string, mods: OdModule[]): Record<string, 'ready' | 'loading' | 'queued'> {
  const status: Record<string, 'ready' | 'loading' | 'queued'> = {};
  for (const mod of mods) {
    const id = mod.requires[0];
    const key = `${placeId}/${id}`;
    status[id] = !m.getSource(key) ? 'queued' : m.isSourceLoaded(key) ? 'ready' : 'loading';
  }
  return status;
}
