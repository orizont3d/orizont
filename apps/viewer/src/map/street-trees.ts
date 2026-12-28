// Rows of procedural trees (ez-tree) along the streets around the hero car park, illustrative. The streets read
// once from the place's own archive (sources.streets, its `ways`) around fx.streetTrees.centre, none in the park's
// footprint (fx.parkTrees.src). Added the first time a step turns fx.streetTrees on, taken away when off.
import { hideOrDrop, showKept } from './clip-plan';
import type { Map as MLMap } from 'maplibre-gl';
import { VectorTile } from '@mapbox/vector-tile';
import { PbfReader } from 'pbf';
import { PMTiles } from 'pmtiles';
import { dataUrl } from '@orizont3d/data/data';
import { treeSince } from '../core/reveal';
import { CARRIAGEWAY_M, parkTreesLook, polygonsOf, streetTreesAlong, streetTreesLook, type RealTree, type StreetTreesLook } from '../core/ez-trees';
import type { Theme } from '../core/types';
import { treeLodLook } from '../three/trees/tree-lod';
import { treeLodAt } from '../core/gpu-tier';
import { tierQualityLevel } from './quality';
import { footprintOf } from './park-trees';
import { streetTreesKey, treesGone, treesLive } from './trees-ready';

const ID = 'three:street-trees';
type Pt = [number, number];
const layerOf = new WeakMap<MLMap, { layer: import('../three/ez-trees-layer').EzTreesLayer; key: string }>();
const tileOf = (lng: number, lat: number, z: number): [number, number] => {
  const n = 2 ** z, r = (lat * Math.PI) / 180;
  return [Math.floor(((lng + 180) / 360) * n), Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n)];
};
type Feat = { props: Record<string, unknown>; geom: { type: string; coordinates: unknown } };
const read = new Map<string, Promise<Feat[]>>();
/** The features of one layer of a PMTiles archive, every tile around the centre (the radius out), at zoom 15 or the
 *  archive's finest; [] when it cannot be read. */
function featuresAround(url: string, layer: string, centre: Pt, radius: number): Promise<Feat[]> {
  const key = `${url}|${layer}|${centre.join()}|${radius}`;
  if (!read.has(key)) read.set(key, (async () => {
    try {
      const pm = new PMTiles(dataUrl(url)), z = Math.min(15, (await pm.getHeader()).maxZoom);
      const [c0, c1] = centre, dLat = radius / 110540, dLng = radius / (111320 * Math.cos((c1 * Math.PI) / 180));
      const [x0, y0] = tileOf(c0 - dLng, c1 + dLat, z), [x1, y1] = tileOf(c0 + dLng, c1 - dLat, z);
      const out: Feat[] = [];
      for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) {
        const t = await pm.getZxy(z, x, y);
        const l = t?.data ? new VectorTile(new PbfReader(new Uint8Array(t.data))).layers[layer] : undefined;
        for (let i = 0; l && i < l.length; i++) { const f = l.feature(i); out.push({ props: f.properties, geom: f.toGeoJSON(x, y, z).geometry as Feat['geom'] }); }
      }
      return out;
    } catch {
      return [];
    }
  })());
  return read.get(key)!;
}
/** The ways of the classes asked, with their class (a way cut by a tile edge comes as two lines). */
async function waysAround(url: string, look: StreetTreesLook, place?: Place): Promise<{ lines: Pt[][]; classOf: string[] }> {
  const lines: Pt[][] = [], classOf: string[] = [];
  const from = look.rowsFrom, fromUrl = from ? place?.sources[from.source]?.url : undefined;
  if (from && !fromUrl) return { lines, classOf };
  for (const f of await featuresAround(fromUrl ?? url, from ? from.layer : 'ways', look.centre, look.radius)) {
    const cls = String((from ? f.props[from.classProp ?? 'hw'] : f.props.class) ?? '');
    if (from ? !from.values.includes(f.props[from.prop] as number | string) : !look.classes.includes(cls)) continue;
    const g = f.geom, parts = (g.type === 'LineString' ? [g.coordinates] : g.type === 'MultiLineString' ? g.coordinates : []) as Pt[][];
    for (const l of parts) { lines.push(l); classOf.push(cls); }
  }
  return { lines, classOf };
}
/** Every carriageway around the centre (core/ez-trees.ts CARRIAGEWAY_M classes), for the canopy treetops on it. */
async function roadsAround(url: string, look: StreetTreesLook): Promise<{ lines: Pt[][]; classOf: string[] }> {
  const lines: Pt[][] = [], classOf: string[] = [];
  for (const f of await featuresAround(url, 'ways', look.centre, look.radius)) {
    const cls = String(f.props.class ?? '');
    if (!CARRIAGEWAY_M[cls]) continue;
    const g = f.geom, parts = (g.type === 'LineString' ? [g.coordinates] : g.type === 'MultiLineString' ? g.coordinates : []) as Pt[][];
    for (const l of parts) { lines.push(l); classOf.push(cls); }
  }
  return { lines, classOf };
}
/** The trees the data has around the centre: the mapped ones (OSM) and, when asked, the canopy model's treetops. */
async function realAround(place: Place, look: StreetTreesLook): Promise<RealTree[]> {
  const out: RealTree[] = [], kinds = look.real ?? [];
  const take = async (src: string, kind: RealTree['kind']) => {
    const url = place.sources[src]?.url; if (!url) return;
    for (const f of await featuresAround(url, 'trees', look.centre, look.radius)) {
      if (f.geom.type !== 'Point') continue;
      const [lng, lat] = f.geom.coordinates as Pt, h = Number(f.props.h);
      out.push({ lng, lat, kind, ...(Number.isFinite(h) && h > 0 ? { h } : {}) });
    }
  };
  if (kinds.includes('osm')) await take('trees', 'osm');
  if (kinds.includes('canopy')) await take('trees-canopy', 'canopy');
  // a treetop of the model within 3 m of a mapped tree is that tree (kept once, as mapped)
  const osm = out.filter((t) => t.kind === 'osm');
  const kept = out.filter((t) => t.kind === 'osm' || !osm.some((o) => Math.hypot((o.lng - t.lng) * 76000, (o.lat - t.lat) * 111000) < 3));
  if (!(look.nearDated && look.nearDated > 0)) return kept;
  // Only the trees that stand by a dated building, measured to its footprint
  const fc = await fetch(dataUrl(`data/${place.id}/dated-buildings.geojson`)).then((r) => (r.ok ? r.json() : null)).catch(() => null) as { features?: { geometry: { type: string; coordinates: unknown }; properties?: { year?: number } }[] } | null;
  const rings: Pt[][] = [], ringYear: number[] = [];
  for (const f of fc?.features ?? []) { const g = f.geometry; const polys = g.type === 'Polygon' ? [g.coordinates as Pt[][]] : g.type === 'MultiPolygon' ? (g.coordinates as Pt[][][]) : []; for (const poly of polys) if (poly[0]) { rings.push(poly[0]); ringYear.push(Number(f.properties?.year) || 0); } }
  const kx = 111320 * Math.cos((look.centre[1] * Math.PI) / 180), ky = 110540, lim = look.nearDated;
  const toSeg = (p: Pt, a: Pt, b: Pt) => { const px = (p[0] - a[0]) * kx, py = (p[1] - a[1]) * ky, dx = (b[0] - a[0]) * kx, dy = (b[1] - a[1]) * ky, l2 = dx * dx + dy * dy, u = l2 ? Math.max(0, Math.min(1, (px * dx + py * dy) / l2)) : 0; return Math.hypot(px - u * dx, py - u * dy); };
  treeSince.length = 0;
  return kept.filter((t) => {
    let best = Infinity, year = 0;
    rings.forEach((r, k) => { for (let i = 0; i < r.length - 1; i++) { const d = toSeg([t.lng, t.lat], r[i], r[i + 1]); if (d < best) { best = d; year = ringYear[k]; } } });
    if (best > lim) return false;
    treeSince.push({ lng: t.lng, lat: t.lat, year });
    return true;
  });
}
async function buildingsAround(place: Place, look: StreetTreesLook): Promise<Pt[][][]> {
  const url = place.sources.buildings?.url;
  if (!look.avoidBuildings || !url) return [];
  return polygonsOf({ features: (await featuresAround(url, 'buildings', look.centre, look.radius)).map((f) => ({ geometry: f.geom })) });
}

/** The building footprints round a point (the park's trees keep 3 m from them, map/park-trees.ts). */
export async function buildingsNear(place: Place, centre: Pt, radius: number): Promise<Pt[][][]> {
  const url = place.sources.buildings?.url;
  if (!url) return [];
  return polygonsOf({ features: (await featuresAround(url, 'buildings', centre, radius)).map((f) => ({ geometry: f.geom })) });
}

/** The open green ground around the centre (sources.utopia `green`: OpenStreetMap parks and woods), for look.fill. */
/** The water areas round the centre (sources.water, OpenStreetMap), no tree on them. */
async function waterAround(place: Place, look: StreetTreesLook): Promise<Pt[][][]> {
  const url = place.sources.water?.url;
  if (!url) return [];
  return polygonsOf({ features: (await featuresAround(url, 'areas', look.centre, look.radius)).map((f) => ({ geometry: f.geom })) });
}
async function greenAround(place: Place, look: StreetTreesLook): Promise<Pt[][][]> {
  const url = place.sources.utopia?.url;
  if (!look.fill || !url) return [];
  return polygonsOf({ features: (await featuresAround(url, 'green', look.centre, look.radius)).map((f) => ({ geometry: f.geom })) });
}

type Place = { id?: string; sources: Record<string, { url?: string } | undefined> };
type Prepared = { trees: ReturnType<typeof streetTreesAlong>; look: StreetTreesLook };
const prepared = new Map<string, Promise<Prepared>>();
/** Everything a look's layer needs before it is made, once per look: the
 *  data read, the variants grown (in the worker), the trees placed. The clip's prewarm and the step share it. */
function prepare(place: Place, fx: Record<string, unknown> | undefined, key: string): Promise<Prepared> {
  const k = `${place.id ?? ''}|${key}`;
  if (!prepared.has(k)) {
    const look = streetTreesLook(fx), url = place.sources.streets!.url!;
    prepared.set(k, (async () => {
      const [ways, park, real, buildings, green, roads, , water] = await Promise.all([waysAround(url, look, place), footprintOf(parkTreesLook(fx).src), realAround(place, look), buildingsAround(place, look), greenAround(place, look),
        roadsAround(url, look), import('../three/trees/grow-async').then((g) => g.growVariants(look.variants.map((name, i) => ({ name, seed: look.seed + i, detail: look.detail })), 12000)), waterAround(place, look)]);
      return { look, trees: streetTreesAlong(ways.lines, look, park, { classOf: ways.classOf, real, buildings, green, roads, water }) };
    })());
  }
  return prepared.get(k)!;
}

const warned = new WeakSet<Place>();
let lastPlace: Place | null = null;
let queued: (Record<string, unknown> | undefined)[] = [];
/** The clip's steps' tree looks prepared ahead (ui/ClipPreview.tsx at the clip's start), one after the other, so
 *  a step's trees are in before its first frame; the street rows here, the park's in map/park-trees.ts. */
export function prewarmTrees(fxs: (Record<string, unknown> | undefined)[]) {
  queued = fxs;
  if (lastPlace) runPrewarm(lastPlace);
}
function runPrewarm(place: Place) {
  const list = queued; queued = [];
  if (!place.sources.streets?.url) return;
  let chain: Promise<unknown> = Promise.resolve();
  for (const fx of list) {
    const key = streetTreesKey(fx);
    if (key) chain = chain.then(() => prepare(place, fx, key)).catch(() => undefined);
  }
  void chain.then(() => import('./park-trees')).then((p) => p.prewarmParkTrees(list)).catch(() => undefined);
}

export async function setStreetTrees(m: MLMap, place: Place, theme: Pick<Theme, 'fx'>, before?: string) {
  lastPlace = place;
  if (queued.length) runPrewarm(place);
  const fx = theme.fx as Record<string, unknown> | undefined;
  const look = streetTreesLook(fx), url = place.sources.streets?.url;
  const has = layerOf.get(m);
  const key = streetTreesKey(fx);
  if (look.enabled && !url && !warned.has(place)) { warned.add(place); console.warn(`${place.id ?? 'place'}: fx.streetTrees draws nothing, the place has no "streets" source`); }
  if (!look.enabled || !url || key === null) { if (has) treesGone(has.key); hideOrDrop(m, ID, 'streetTrees', () => { if (has && m.getLayer(ID)) m.removeLayer(ID); layerOf.delete(m); }); return; }
  // With `?f=gpu-tier` the far trees turn to cards sooner on a low tier (core/gpu-tier.ts treeLodAt); without the
  // flag the level read is 0 and the look is the story's, as before.
  const lod0 = treeLodAt(tierQualityLevel(m), treeLodLook(fx));
  // core/quality-tiers.ts level 2: the rows as cards only (never the full tree)
  const lod = (fx?.streetTrees as { cardsOnly?: boolean } | undefined)?.cardsOnly ? { ...lod0, enabled: true, fullPx: Infinity } : lod0;
  const rowsHidden = !!(look as { rowsHidden?: boolean }).rowsHidden;
  if (has?.key === key) { has.layer.setRowsHidden(rowsHidden); showKept(m, ID); if (!m.getLayer(ID)) m.addLayer(has.layer, before); treesLive(key, has.layer.settled); return; }
  const [{ trees }, { EzTreesLayer }] = await Promise.all([prepare(place, fx, key), import('../three/ez-trees-layer')]);
  if (!m.getStyle()) return;
  const now = layerOf.get(m);
  if (now) { treesGone(now.key); now.layer.set(trees, look, lod); now.layer.setRowsHidden(rowsHidden); now.key = key; showKept(m, ID); if (!m.getLayer(ID)) m.addLayer(now.layer, before); treesLive(key, now.layer.settled); return; }
  const layer = new EzTreesLayer(ID, trees, look, lod);
  layer.setRowsHidden(rowsHidden);
  m.addLayer(layer, before);
  layerOf.set(m, { layer, key });
  treesLive(key, layer.settled);
}
