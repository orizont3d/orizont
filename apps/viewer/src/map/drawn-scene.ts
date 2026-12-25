// The view as a drawing's input: the basemap's streets, water and green, and the place's buildings with their
// year, projected to the screen's pixels; only what touches the screen, capped so a dense view stays light.
import { dataUrl } from '@orizont3d/data/data';
import type { Map as MLMap, MapGeoJSONFeature } from 'maplibre-gl';
import { finestFeatures, polygonsOf } from '../core/tiles';
import { WASH, type DrawnInput } from '../core/drawn-reveal';
import type { Place } from '../core/types';
import { addSource } from './style-layers';
import { groundIn } from './view-queries';
import { drawnSourceIds } from '../core/drawn-sources';

type Pt = [number, number];

/** The hidden sources the drawn paper adds for its trees (their own keys, so a module's own source is never touched). */
export const DRAWN_TREES = { mapped: 'fx:drawn:trees', canopy: 'fx:drawn:canopy' };

/** The drawing's shapes from other sources of the place than today's buildings and trees: the
 *  built-up mass read off the 1955 sheet as the "buildings", its houses and orchard trees (points with `kind`) as the trees. */
/** ONE reading of a look's sources, for the
 *  player, the export and the Story paper alike (the Story paper read today's buildings whatever the look said). */
export function drawnFromOf(look: { buildingsFrom?: string; marksFrom?: string; strokesFrom?: string; treesAsSigns?: boolean }): DrawnFrom {
  return { buildings: look.buildingsFrom || undefined, marks: look.marksFrom || undefined, strokes: look.strokesFrom || undefined, treesAsSigns: look.treesAsSigns };
}
/** The cap on the footprints read: every one for the flat patches, 5,000 for drawn outlines. */
export const drawnCapOf = (look: { buildingsFlat?: boolean; buildingsMono?: boolean }) => (look.buildingsFlat || look.buildingsMono ? 80000 : 5000);

export interface DrawnFrom { buildings?: string; marks?: string; /** A sheet's own strokes in place of today's ground. */ strokes?: string; /** ~19:40: today's trees as the sheet's orchard signs (the same crown, the same size). */ treesAsSigns?: boolean }
/** A GeoJSON source's features once each (the tiles repeat them), by id or first coordinate. */
function onceEach(m: MLMap, key: string): MapGeoJSONFeature[] {
  const seen = new Set<string>(), out: MapGeoJSONFeature[] = [];
  for (const f of m.querySourceFeatures(key) as MapGeoJSONFeature[]) {
    const g = f.geometry as { coordinates?: unknown }, k = String(f.id ?? JSON.stringify(g.coordinates).slice(0, 48));
    if (seen.has(k)) continue; seen.add(k); out.push(f);
  }
  return out;
}

/** Whether the sources a look draws from have tiles for this
 *  view: today's buildings from tiles at the map's own zoom (not a cached finer tile alone), a sheet's marks loaded. */
export function drawnSourcesReady(m: MLMap | null, placeId: string, look: { trace?: boolean; buildingsFrom?: string; marksFrom?: string; strokesFrom?: string }): boolean {
  if (!m || !m.getStyle()) return false;
  if (look.strokesFrom) { const k = `${placeId}/${look.strokesFrom}`; if (!m.getSource(k) || !m.isSourceLoaded(k)) return false; }
  // 'none' = no marks at all (as setDrawnSources reads it): nothing to wait for
  if (look.marksFrom && look.marksFrom !== 'none') { const k = `${placeId}/${look.marksFrom}`; if (!m.getSource(k) || !m.isSourceLoaded(k)) return false; }
  if (look.trace !== false && !look.buildingsFrom && !look.strokesFrom) {
    const k = `${placeId}/buildings`;
    if (!m.getSource(k) || !m.isSourceLoaded(k)) return false;
    const z = Math.floor(m.getZoom());
    return (m.querySourceFeatures(k, { sourceLayer: 'buildings' }) as (MapGeoJSONFeature & { _z?: number })[]).some((f) => f._z === z || f._z === z + 1);
  }
  return true;
}

/** The cause was the cap. A z12 tile
 *  holds the whole city (~43,000 footprints) in the tile's own order, which runs region by region; the first 5,000
 *  were one corner. The cap now keeps every k-th item over the whole list, so the pick spans the frame. Pure. */
export function evenly<T>(items: T[], cap: number): T[] {
  if (items.length <= cap) return items;
  const k = items.length / cap, out: T[] = [];
  for (let i = 0; i < cap; i++) out.push(items[Math.floor(i * k)]);
  return out;
}

export function drawnInputOf(m: MLMap, placeId: string, maxBuildings = 12000, from: DrawnFrom = {}): DrawnInput {
  const c = m.getContainer();
  const w = c.clientWidth, h = c.clientHeight;
  const b = m.getBounds();
  const px = (ring: number[][]): Pt[] => ring.map(([lng, lat]) => { const p = m.project([lng, lat]); return [p.x, p.y]; });
  const onScreen = (pts: Pt[]) => pts.some(([x, y]) => x >= -w * 0.1 && x <= w * 1.1 && y >= -h * 0.1 && y <= h * 1.1);
  const ground = from.strokes ? { roads: [] as { line: [number, number][]; cls: string }[], water: [] as [number, number][][], green: [] as [number, number][][], greenClass: [] as string[] } : groundIn(m, [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()]);
  const roads: DrawnInput['roads'] = ground.roads.map((r) => ({ line: px(r.line), cls: r.cls })).filter((r) => onScreen(r.line));
  if (from.strokes) { const sk = `${placeId}/${from.strokes}`; if (m.getSource(sk)) for (const f of onceEach(m, sk)) { if (f.geometry.type !== 'LineString') continue; const line = px(f.geometry.coordinates as number[][]); if (onScreen(line)) roads.push({ line, cls: Number(f.properties?.len_m) > 800 ? 'primary' : 'sheet', rank: Number(f.properties?.rank ?? roads.length) }); } }
  const water = ground.water.map(px).filter(onScreen);
  const greenAll = ground.green.map((r, i) => ({ ring: px(r), cls: ground.greenClass[i] ?? '' })).filter((g) => onScreen(g.ring));
  const green = greenAll.map((g) => g.ring), greenClass = greenAll.map((g) => g.cls);
  const buildings: DrawnInput['buildings'] = [];
  // 'none' = no buildings at all (the sheet's own ink stands for them).
  const key = from.buildings === 'none' ? '' : `${placeId}/${from.buildings ?? 'buildings'}`;
  if (key && m.getSource(key)) {
    // Every footprint on screen first, then the cap as an even pick (evenly): never the first N of the tile's order.
    const all: DrawnInput['buildings'] = [];
    for (const f of from.buildings ? onceEach(m, key) : finestFeatures(m, key, 'buildings')) {
      const year = typeof f.properties?.year === 'number' && f.properties.year > 0 ? (f.properties.year as number) : null;
      for (const poly of polygonsOf(f.geometry)) {
        const ring = px(poly[0] as number[][]);
        if (onScreen(ring)) all.push({ ring, year, id: String(f.properties?.id ?? f.id ?? all.length) });
      }
    }
    buildings.push(...evenly(all, maxBuildings));
    // The verification probe (under &perf=1 only): what the buildings' source held when the view was read.
    if (typeof window !== 'undefined' && (window as unknown as { __odPerfOn?: boolean }).__odPerfOn) {
      const raw = m.querySourceFeatures(key, from.buildings ? undefined : { sourceLayer: 'buildings' }), zs: Record<string, number> = {};
      for (const f of raw as (MapGeoJSONFeature & { _z?: number })[]) { const z = String(f._z ?? 'none'); zs[z] = (zs[z] || 0) + 1; }
      (window as unknown as { __odBuildings?: unknown }).__odBuildings = { key, loaded: m.isSourceLoaded(key), raw: raw.length, byZ: zs, onScreen: all.length, kept: buildings.length, zoom: Math.round(m.getZoom() * 100) / 100, w, h };
    }
  } else if (typeof window !== 'undefined' && (window as unknown as { __odPerfOn?: boolean }).__odPerfOn) (window as unknown as { __odBuildings?: unknown }).__odBuildings = { key, missing: true };
  // Trees: the mapped ones and the canopy model's treetops, from the hidden sources the drawn paper adds (DRAWN_TREES).
  const mpp = (40075016.686 * Math.cos((m.getCenter().lat * Math.PI) / 180)) / (512 * 2 ** m.getZoom());
  const trees: NonNullable<DrawnInput['trees']> = [];
  const fields: NonNullable<DrawnInput['fields']> = [], houses: NonNullable<DrawnInput['houses']> = [];
  if (from.marks) {
    // The sheet's marks: the orchard trees as small crowns (2.5 m), the houses as tiny "buildings" the pen ticks.
    const mk = `${placeId}/${from.marks}`;
    if (m.getSource(mk)) for (const f of onceEach(m, mk)) {
      if (f.geometry.type !== 'Point') continue;
      const [x, y] = px([f.geometry.coordinates as number[]])[0];
      if (x < -20 || x > w + 20 || y < -20 || y > h + 20) continue;
      // The signs at the sheet's own size on screen (never under
      // 3.2 px a crown, 2.4 px a house half-side at 1920 wide), as the sheet prints them, not as measured crowns.
      const k = w / 1920;
      if (f.properties?.kind === 'tree') { if (trees.length < 12000) trees.push({ p: [x, y], r: Math.max(2.5 / mpp, 3.2 * k), mapped: true, symbol: true, id: `m${trees.length}` }); }
      // With the sheet's own house polygons (buildingsFrom), the house signs are not drawn again.
      else if (!from.buildings && buildings.length < maxBuildings) { const s = Math.max(5 / mpp, 2.4 * k); const ring: Pt[] = [[x - s, y - s], [x + s, y - s], [x + s, y + s], [x - s, y + s], [x - s, y - s]]; buildings.push({ ring, year: null, id: `h${buildings.length}` }); houses.push({ ring, id: `h${houses.length}` }); }
    }
    // The orchards: the tree signs grouped on a grid of ~45 m cells (a cell with two signs or more, and its
    // neighbours), each cell a small wash in one of two olive hues: the sheet's orchards as areas, nothing of today.
    const cell = Math.max(6, 45 / mpp), cells = new Map<string, number>();
    for (const t of trees) { const key = `${Math.floor(t.p[0] / cell)}:${Math.floor(t.p[1] / cell)}`; cells.set(key, (cells.get(key) ?? 0) + 1); }
    const full = new Set<string>();
    for (const [key, n] of cells) if (n >= 2) { const [cx, cy] = key.split(':').map(Number); for (const dx of [-1, 0, 1]) for (const dy of [-1, 0, 1]) full.add(`${cx + dx}:${cy + dy}`); }
    for (const key of full) {
      const [cx, cy] = key.split(':').map(Number), x0 = cx * cell, y0 = cy * cell;
      if (fields.length >= 6000) break;
      fields.push({ ring: [[x0, y0], [x0 + cell, y0], [x0 + cell, y0 + cell], [x0, y0 + cell], [x0, y0]], color: (cx + cy) % 3 === 0 ? WASH.orchardB : WASH.orchard });
    }
    return { w, h, roads, buildings, water, green, greenClass, trees, fields, houses, mpp };
  }
  for (const [key, mapped] of [[DRAWN_TREES.mapped, true], [DRAWN_TREES.canopy, false]] as const) {
    if (!m.getSource(key)) continue;
    for (const f of finestFeatures(m, key, 'trees')) {
      if (trees.length >= (from.treesAsSigns && mapped ? 30000 : 8000) || f.geometry.type !== 'Point') continue; // as signs: every mapped tree of the frame (thinned in timeScene only where a sign would overlap)
      const [x, y] = px([f.geometry.coordinates as number[]])[0];
      if (x < -20 || x > w + 20 || y < -20 || y > h + 20) continue;
      const crownM = mapped ? 3.5 : Math.min(7, Math.max(2.5, ((f.properties?.h as number) ?? 12) * 0.25));
      if (from.treesAsSigns && mapped) trees.push({ p: [x, y], r: Math.max(2.5 / mpp, 3), mapped: true, symbol: true, id: `${mapped ? 't' : 'c'}${f.id ?? trees.length}` });
      else trees.push({ p: [x, y], r: crownM / mpp, mapped, id: `${mapped ? 't' : 'c'}${f.id ?? trees.length}` });
    }
  }
  return { w, h, roads, buildings, water, green, greenClass, trees, mpp };
}

/** The place sources a drawn look reads (a sheet's strokes, its marks, its mass) added to the map with an
 *  invisible layer each, so their tiles load and querySourceFeatures finds them; nothing else of them is drawn. */
export function setDrawnSources(m: MLMap, place: Place, look: { enabled?: boolean; strokesFrom?: string; marksFrom?: string; buildingsFrom?: string }) {
  if (!m.getStyle() || !look.enabled) return;
  const ids = drawnSourceIds(look);
  for (const id of ids.own) {
    if (!place.sources[id]) continue;
    addSource(m, place, id);
    const key = `${place.id}/${id}`, lid = `fx:drawn-src:${id}`;
    if (m.getSource(key) && !m.getLayer(lid)) m.addLayer({ id: lid, type: 'circle', source: key, paint: { 'circle-opacity': 0, 'circle-radius': 0.1, 'circle-stroke-width': 0 } });
  }
  // Today's drawing reads the place's buildings; that source came
  // only with the 3D buildings module (async, and not on every step), so the view was often read without it. The
  // drawing adds the source itself, with an invisible fill that keeps its tiles loading at the view's zoom.
  if (ids.buildings && place.sources.buildings) {
    addSource(m, place, 'buildings');
    const key = `${place.id}/buildings`, lid = 'fx:drawn-src:buildings';
    if (m.getSource(key) && !m.getLayer(lid)) m.addLayer({ id: lid, type: 'fill', source: key, 'source-layer': 'buildings', paint: { 'fill-opacity': 0 } });
  }
  // Today's trees (the mapped ones, the canopy model's treetops) as hidden sources: the Story paper added them for
  // itself and took them away when it left, so the clip's drawing had no tree of today; the drawing adds them here.
  if (ids.trees) ensureDrawnTrees(m, place);
}

/** The place's tree tiles as hidden sources (an invisible layer each, so the tiles load); nothing when already there. */
export function ensureDrawnTrees(m: MLMap, place: Place) {
  if (!m.getStyle()) return;
  const urls: [string, string | undefined][] = [[DRAWN_TREES.mapped, place.sources.trees?.kind === 'pmtiles' ? `pmtiles://${dataUrl(place.sources.trees.url)}` : undefined], [DRAWN_TREES.canopy, place.sources['trees-canopy']?.kind === 'pmtiles' ? `pmtiles://${dataUrl(place.sources['trees-canopy'].url)}` : undefined]];
  for (const [key, url] of urls) {
    if (!url || m.getSource(key)) continue;
    try { m.addSource(key, { type: 'vector', url }); m.addLayer({ id: key, type: 'circle', source: key, 'source-layer': 'trees', minzoom: 13, paint: { 'circle-opacity': 0, 'circle-radius': 1 } }); } catch { /* the style is changing: again at the next read */ }
  }
}
