// The hex board on a map (core/hex-board.ts, three/hex-board-layer.ts). Added while a step turns fx.hexBoard on AND
// the visit carries?f=zi20-tabla or the open story lists it in its `flags`; hidden or taken away otherwise. Wired with
// one line in map/three-layers/wire-later.ts.
//
// What it reads, once per place:
//  - the analysis's own cells: the place's `play` archive, layer `cells` (H3 resolution 9: id, pop, park_ok_pct);
//  - the terrain: the place's `terrain` source (Terrarium tiles), through map/terrain-heights.ts, a mean of seven
//    points per hexagon. It is fetched by this module, so the board does not wait for the map's own terrain tiles;
//  - for the tree symbols: the free parks of the same archive (layer `places`, kind = park) and, when the place has
//    it, the trees mapped per cell in the `hex` archive (layer `hex`, `trees`).
// A cell whose terrain could not be read stands flat at the plinth (never a guessed height). On the clip's clock frame
// by frame when the preview or the export sets it (core/hex-board.ts setHexBoardClock); otherwise from the step's
// arrival. Under reduced motion the board stands at once and the sizes crossfade.
import { MercatorCoordinate, type Map as MLMap } from 'maplibre-gl';
import { VectorTile } from '@mapbox/vector-tile';
import { PbfReader } from 'pbf';
import { PMTiles } from 'pmtiles';
import { animSeconds, exporting } from '../core/anim-clock';
import { dataUrl } from '@orizont3d/data/data';
import { fxOf } from '../core/fx';
import {
  apronCells, hashId, seeded, VIOLET_CLASSES, UNKNOWN_COLOR, TRAY_SEA_OVER, NO_VALUE_DEPTH, setBoardDensity, bandEdges, bandOf, grayOf, LOWPOLY_TINTS, setBoardBands, stylePieces, WATER_LAYER, type PrismState, type StyleSite, boardClouds, boardEnd, boardGrid, boardInstances, boardPhase, boardPieces, boardRows, boardTier, hexBoardClock, hexBoardFlagged, HEX_BOARD_FLAG, hexBoardLook, meanIn,
  onHexBoardClock, prismHeight, boardBase, riseDelays, samplePoints, setBoardTable, type ApronCell, type BoardAtom, type BoardGrid, type BoardRes, type HexBoardLook,
} from '../core/hex-board';
import { prefersReducedMotion } from '../core/motion';
import { storyFlagOn } from '../core/story-flags';
import { AREA_KM2, CLASS_COLORS, heightM, HEIGHT_FULL_DENSITY, HEIGHT_FULL_M } from '../core/park-access';
import { classOfCuts } from '../core/hex-pop';
import { day20Caption, setDay20Caption } from '../core/day20-caption';
import type { Place, Theme } from '../core/types';
import type { BoardDraw, BoardLabel } from '../three/hex-board-layer';
import { hideOrDrop, showKept } from './clip-plan';
import { nextFrame } from './frame-cap';
import { qualityLevel } from './quality';
import { terrainHeights } from './terrain-heights';

export const HEX_BOARD_LAYER = 'three:hex-board';
type Layer = import('../three/hex-board-layer').HexBoardLayer;
type Pt = [number, number];

interface Raw { centre: Pt; cells: { id: string; lng: number; lat: number; pop: number; share: number | null }[]; parks: Pt[][][]; trees: Map<string, number> | null }
interface Loaded { centre: Pt; grid: BoardGrid; elevAt: (x: number, y: number, radius: number, rot: number) => number | null; flat: number; toLngLat: (x: number, y: number) => Pt; toLocal: (lng: number, lat: number) => Pt; /** The density classes' two cuts (residents per km2, manifest `hex-pop`), null when the place has none. */ densityBreaks: number[] | null; /** The residents' scale (m per 1,000 per km2, manifest hex-pop): the key's and the board's one source. */ per1000: number | null }
/** The place's water (OSM: lakes as areas, the rivers as lines) and woods (OSM wood, the smell-green
 *  pipeline's), read once per place and only when a step asks for them. */
interface Nature { lakes: Pt[][][]; rivers: Pt[][]; woods: Pt[][][]; /** The named rivers' lines (for their signs). */ named: { name: string; line: Pt[] }[]; /** Neighbourhoods: name and outer ring (subunits.geojson). */ districts: { name: string; ring: Pt[] }[] }

const layers = new WeakMap<MLMap, { layer: Layer; key: string; place: string }>();
const runs = new WeakMap<MLMap, () => void>();
const tokens = new WeakMap<MLMap, object>();
const loads = new Map<string, Promise<Loaded | null>>();
const aprons = new Map<string, ApronCell[]>();
/** The place's park-access stats (the honest caption's sensitivity table), fetched once per place; null when missing. */
const captions = new Map<string, Promise<Record<string, unknown> | null>>();
function parkAccessStats(place: Place): Promise<Record<string, unknown> | null> {
  let p = captions.get(place.id);
  if (!p) {
    p = fetch(dataUrl(`data/${place.id}/manifest.json`)).then((r) => (r.ok ? r.json() : null)).then((j) => (j?.['park-access']?.stats ?? null) as Record<string, unknown> | null).catch(() => null);
    captions.set(place.id, p);
  }
  return p;
}
const natures = new Map<string, Promise<Nature>>();
const LAKE_KINDS = new Set(['water', 'pond', 'reservoir', 'river', 'lake', 'basin']);
const RIVER_KINDS = new Set(['rau', 'river', 'canal']);
function natureOf(place: Place): Promise<Nature> {
  let p = natures.get(place.id);
  if (!p) {
    p = (async (): Promise<Nature> => {
      const out: Nature = { lakes: [], rivers: [], woods: [], named: [], districts: [] };
      const water = place.sources?.water?.url;
      if (water) {
        try {
          const a = await readArchive(water, ['areas', 'lines'], 13);
          // A covered tank is mapped as a reservoir named for it: not water on the surface.
          for (const f of a.areas) if (LAKE_KINDS.has(String(f.props.kind)) && !/rezervor/i.test(String(f.props.name ?? ''))) out.lakes.push(...ringsOf(f.geom));
          for (const f of a.lines) if (RIVER_KINDS.has(String(f.props.kind)) && String(f.props.name ?? '') !== 'Canalul Morii') { const g = f.geom, ls = g.type === 'LineString' ? [g.coordinates as Pt[]] : g.type === 'MultiLineString' ? (g.coordinates as Pt[][]) : []; out.rivers.push(...ls); const nm = String(f.props.name ?? ''); if (nm) for (const l of ls) out.named.push({ name: nm, line: l }); }
        } catch { /* no water: none drawn */ }
      }
      try {
        const r = await fetch(dataUrl(`data/${place.id}/smell-green.geojson`));
        if (r.ok) { const j = await r.json() as { features: { properties: { kind?: string }; geometry: Feat['geom'] }[] }; for (const f of j.features) if (f.properties.kind === 'wood') out.woods.push(...ringsOf(f.geometry)); }
      } catch { /* no woods: no trees */ }
      try {
        const r = await fetch(dataUrl(`data/${place.id}/subunits.geojson`));
        if (r.ok) { const j = await r.json() as { features: { properties: { name?: string }; geometry: Feat['geom'] }[] }; for (const f of j.features) { const rg = ringsOf(f.geometry)[0]?.[0]; if (f.properties.name && rg) out.districts.push({ name: f.properties.name, ring: rg }); } }
      } catch { /* no neighbourhoods: no flags */ }
      return out;
    })();
    natures.set(place.id, p);
  }
  return p;
}
const boxOf = (poly: Pt[][]) => { let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity; for (const q of poly[0] ?? []) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); } return { x0, x1, y0, y1 }; };
/** The share of a hexagon's seven sample points inside the polygons (bounding boxes first). */
function shareIn(polys: { poly: Pt[][]; b: ReturnType<typeof boxOf> }[], pts: Pt[]): number {
  let n = 0;
  for (const [lng, lat] of pts) if (polys.some(({ poly, b }) => lng >= b.x0 && lng <= b.x1 && lat >= b.y0 && lat <= b.y1 && inPolygon(poly, lng, lat))) n += 1;
  return n / pts.length;
}
/** The distance (m) from a point to the nearest river line, in the board's local metres. */
function riverNear(rivers: Pt[][], x: number, y: number): number {
  let best = Infinity;
  for (const l of rivers) for (let i = 1; i < l.length; i++) {
    const [ax, ay] = l[i - 1], [bx, by] = l[i], dx = bx - ax, dy = by - ay, len = dx * dx + dy * dy;
    const t = len > 0 ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / len)) : 0;
    best = Math.min(best, Math.hypot(x - (ax + t * dx), y - (ay + t * dy)));
  }
  return best;
}
const alone = new WeakMap<MLMap, { vis: Map<string, string>; terrain: ReturnType<MLMap['getTerrain']>; watch?: () => void }>();
function trayAlone(m: MLMap, on: boolean) {
  const was = alone.get(m);
  if (on) {
    const st = was ?? { vis: new Map<string, string>(), terrain: m.getTerrain() };
    for (const l of m.getStyle().layers) {
      if (l.type === 'background' || l.id === HEX_BOARD_LAYER) continue;
      const v = String(m.getLayoutProperty(l.id, 'visibility') ?? 'visible');
      if (v === 'none') continue;
      if (!st.vis.has(l.id)) st.vis.set(l.id, v);
      m.setLayoutProperty(l.id, 'visibility', 'none');
    }
    if (m.getTerrain()) { if (!was) st.terrain = m.getTerrain(); m.setTerrain(null); }
    // A layer added after the tray came (Story's own, a module's) is hidden too, while the tray stands.
    if (!st.watch) { st.watch = () => { if (alone.get(m)) trayAlone(m, true); }; m.on('styledata', st.watch); }
    alone.set(m, st);
    if (typeof document !== 'undefined') document.documentElement.dataset.tray = '1';
  } else if (was) {
    if (was.watch) m.off('styledata', was.watch);
    alone.delete(m);
    for (const [id, v] of was.vis) if (m.getLayer(id)) m.setLayoutProperty(id, 'visibility', v as 'visible');
    if (was.terrain && !m.getTerrain()) m.setTerrain(was.terrain);
    alone.delete(m);
    if (typeof document !== 'undefined') delete document.documentElement.dataset.tray;
  }
}
const drawn = new WeakMap<MLMap, { grid: BoardGrid; apron: ApronCell[]; look: HexBoardLook; draw: BoardDraw }>();

const tileOf = (lng: number, lat: number, z: number): Pt => {
  const n = 2 ** z, r = (lat * Math.PI) / 180;
  return [Math.floor(((lng + 180) / 360) * n), Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n)];
};

type Feat = { props: Record<string, unknown>; geom: { type: string; coordinates: unknown } };
/** Every feature of the layers asked, over the whole archive, at zoom 12 or the archive's nearest (at most 64 tiles). */
async function readArchive(url: string, want: string[], zoom = 12): Promise<Record<string, Feat[]>> {
  const pm = new PMTiles(dataUrl(url)), h = await pm.getHeader();
  let z = Math.max(h.minZoom, Math.min(zoom, h.maxZoom));
  const span = (zz: number) => { const [x0, y0] = tileOf(h.minLon, h.maxLat, zz), [x1, y1] = tileOf(h.maxLon, h.minLat, zz); return { x0, y0, x1, y1, n: (x1 - x0 + 1) * (y1 - y0 + 1) }; };
  while (z > h.minZoom && span(z).n > 64) z -= 1;
  const { x0, y0, x1, y1 } = span(z);
  const out: Record<string, Feat[]> = Object.fromEntries(want.map((w) => [w, []]));
  const jobs: Promise<void>[] = [];
  for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) jobs.push((async () => {
    const t = await pm.getZxy(z, x, y);
    if (!t?.data) return;
    const vt = new VectorTile(new PbfReader(new Uint8Array(t.data)));
    for (const w of want) { const l = vt.layers[w]; for (let i = 0; l && i < l.length; i++) { const f = l.feature(i); out[w].push({ props: f.properties, geom: f.toGeoJSON(x, y, z).geometry as Feat['geom'] }); } }
  })());
  await Promise.all(jobs);
  return out;
}
const ringsOf = (g: Feat['geom']): Pt[][][] => (g.type === 'Polygon' ? [g.coordinates as Pt[][]] : g.type === 'MultiPolygon' ? (g.coordinates as Pt[][][]) : []);

/** The cells (each once: the bounding box of its pieces across tile edges gives the hexagon's centre), the parks, the trees. */
async function readRaw(place: Place): Promise<Raw | null> {
  const play = place.sources?.play?.url;
  if (!play) return null;
  const a = await readArchive(play, ['cells', 'places']);
  const boxes = new Map<string, { x0: number; x1: number; y0: number; y1: number; pop: number; share: number | null }>();
  for (const f of a.cells) {
    const id = String(f.props.id ?? ''), pop = Number(f.props.pop), pct = Number(f.props.park_ok_pct);
    if (!id || !Number.isFinite(pop)) continue;
    let b = boxes.get(id);
    // A cell without residents has no share (the archive writes 0 there): null, never a class.
    if (!b) boxes.set(id, b = { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity, pop, share: pop > 0 && Number.isFinite(pct) ? pct : null });
    for (const poly of ringsOf(f.geom)) for (const q of poly[0] ?? []) { b.x0 = Math.min(b.x0, q[0]); b.x1 = Math.max(b.x1, q[0]); b.y0 = Math.min(b.y0, q[1]); b.y1 = Math.max(b.y1, q[1]); }
  }
  const cells = [...boxes].filter(([, b]) => Number.isFinite(b.x0)).map(([id, b]) => ({ id, lng: (b.x0 + b.x1) / 2, lat: (b.y0 + b.y1) / 2, pop: b.pop, share: b.share }));
  if (cells.length < 2) return null;
  const parks = a.places.filter((f) => f.props.kind === 'park' && f.props.free !== false).flatMap((f) => ringsOf(f.geom));
  let trees: Map<string, number> | null = null;
  const hex = place.sources?.hex?.url;
  if (hex) {
    try {
      const h = await readArchive(hex, ['hex']);
      trees = new Map();
      for (const f of h.hex) { const id = String(f.props.id ?? ''), n = Number(f.props.trees); if (id && Number.isFinite(n) && !trees.has(id)) trees.set(id, n); }
    } catch { trees = null; }
  }
  const centre: Pt = [cells.reduce((s, c) => s + c.lng, 0) / cells.length, cells.reduce((s, c) => s + c.lat, 0) / cells.length];
  return { centre, cells, parks, trees };
}

const inRing = (ring: Pt[], x: number, y: number) => {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
};
const inPolygon = (poly: Pt[][], x: number, y: number) => !!poly[0] && inRing(poly[0], x, y) && !poly.slice(1).some((hole) => inRing(hole, x, y));

/** The place's board data: the cells in the layer's own local metres, the terrain and the green share sampled, the grid. */
function load(place: Place, apronM: number): Promise<Loaded | null> {
  const key = `${place.id}|${apronM}`;
  let p = loads.get(key);
  if (!p) {
    p = (async (): Promise<Loaded | null> => {
      const raw = await readRaw(place);
      if (!raw) return null;
      const o = MercatorCoordinate.fromLngLat(raw.centre, 0), s = o.meterInMercatorCoordinateUnits();
      const toLocal = (lng: number, lat: number): Pt => { const q = MercatorCoordinate.fromLngLat([lng, lat], 0); return [(q.x - o.x) / s, -(q.y - o.y) / s]; };
      const toLngLat = (x: number, y: number): Pt => { const q = new MercatorCoordinate(o.x + x * s, o.y - y * s, 0).toLngLat(); return [q.lng, q.lat]; };
      const local = raw.cells.map((c) => { const [x, y] = toLocal(c.lng, c.lat); return { ...c, x, y }; });
      let far = 0;
      for (const c of local) far = Math.max(far, Math.hypot(c.x, c.y));
      const terrain = place.sources?.terrain;
      let heightAt: ((lng: number, lat: number) => number | null) | null = null;
      if (terrain?.url) { try { heightAt = await terrainHeights(terrain.url, terrain.tileSize ?? 256, raw.centre[0], raw.centre[1], (far + apronM + 2000) / 1000, terrain.maxzoom); } catch { heightAt = null; } }
      let flat = 0;
      const elevAt = (x: number, y: number, radius: number, rot: number): number | null => {
        const v = heightAt ? meanIn((px, py) => { const [lng, lat] = toLngLat(px, py); return heightAt!(lng, lat); }, x, y, radius, rot) : null;
        if (v === null) flat += 1;
        return v;
      };
      // A first grid without heights gives the hexagon's size and turn for the samples.
      const bare = boardGrid(local.map((c) => ({ id: c.id, x: c.x, y: c.y, pop: c.pop, sharePct: c.share, elev: null })));
      if (!bare) return null;
      const h9 = bare.hex[9];
      const atoms: BoardAtom[] = local.map((c) => {
        const pts = samplePoints(c.x, c.y, h9.radius, h9.rot).map((q) => toLngLat(q.x, q.y));
        const green = raw.parks.length ? pts.filter(([lng, lat]) => raw.parks.some((poly) => inPolygon(poly, lng, lat))).length / pts.length : null;
        return { id: c.id, x: c.x, y: c.y, pop: c.pop, sharePct: c.share, elev: elevAt(c.x, c.y, h9.radius, h9.rot), green, trees: raw.trees ? raw.trees.get(c.id) ?? 0 : null };
      });
      // The city's limit (boundary.geojson), for the board's holes (filled) and the people's tray (its edge).
      const lim = await fetch(dataUrl(`data/${place.id}/boundary.geojson`)).then((r) => (r.ok ? r.json() : null)).catch(() => null) as { geometry?: Feat['geom']; features?: { geometry: Feat['geom'] }[] } | null;
      const limGeom = lim?.features?.[0]?.geometry ?? lim?.geometry ?? null;
      const limPolys = limGeom ? ringsOf(limGeom) : [];
      const insideLim = limPolys.length ? (x: number, y: number) => { const [lng, lat] = toLngLat(x, y); return limPolys.some((poly) => inPolygon(poly, lng, lat)); } : undefined;
      const grid = boardGrid(atoms, elevAt, insideLim);
      if (!grid) return null;
      // The density classes' cuts from the manifest (scripts/hex-pop.mts), never typed here: none, no density colors.
      const hp = await fetch(dataUrl(`data/${place.id}/manifest.json`)).then((r) => (r.ok ? r.json() : null)).then((j) => (j?.['hex-pop']?.stats ?? null) as Record<string, unknown> | null).catch(() => null);
      // Five classes on the quintiles: the four cuts, ascending, or none.
      const q5 = [1, 2, 3, 4].map((k) => Number(hp?.[`r9_q5_break_${k}`]));
      let densityBreaks: number[] | null = q5.every(Number.isFinite) && q5.every((v, k) => k === 0 || v > q5[k - 1]) ? q5 : null;
      // Each resolution 9 cell's density on its own area (scripts/hex-pop.mts); without the file no density classes.
      const hc = densityBreaks ? await fetch(dataUrl(`data/${place.id}/hex-pop.json`)).then((r) => (r.ok ? r.json() : null)).then((j) => (j?.cells ?? null) as Record<string, [number, number]> | null).catch(() => null) : null;
      if (hc) { for (const c of grid.cells[9]) { const v = hc[c.id]; if (v && Number.isFinite(v[1])) c.density = v[1]; } }
      else densityBreaks = null;
      // The terrain-only cells that touch the city's limit (any of 13 points of the hexagon inside it).
      if (limPolys.length) {
        const r9 = grid.hex[9].radius;
        for (const c of grid.cells[9]) {
          if (!c.filler) continue;
          const pts = [[0, 0], ...Array.from({ length: 12 }, (_, k) => [Math.cos((k * Math.PI) / 6) * 0.92 * r9, Math.sin((k * Math.PI) / 6) * 0.92 * r9])];
          c.edge = pts.some(([dx, dy]) => { const [lng, lat] = toLngLat(c.x + dx, c.y + dy); return limPolys.some((poly) => inPolygon(poly, lng, lat)); });
        }
      }
      const p1 = Number(hp?.r9_height_m_per_1000), per1000 = Number.isFinite(p1) && p1 > 0 ? p1 : null;
      return { centre: raw.centre, grid, elevAt, flat, toLngLat, toLocal, densityBreaks, per1000 };
    })().catch(() => null);
    loads.set(key, p);
    void p.then((v) => { if (!v) loads.delete(key); });
  }
  return p;
}

/** What the layer draws for a look: the prisms at both ends of the transition, the symbols of the sizes in use, the clouds. */
function drawOf(place: Place, data: Loaded, look: HexBoardLook, level: number, nature: Nature | null = null): { draw: BoardDraw; apron: ApronCell[] } {
  const tier = boardTier(look.quality, level);
  const akey = `${place.id}|${look.apron}|${tier.apron}|${look.apronRes}`;
  let apron = aprons.get(akey);
  // At the city's own size an apron of the same width holds about seven times as many hexagons.
  if (!apron) { apron = apronCells(data.grid, look.apron, look.apronRes === 9 ? tier.apron * 7 : tier.apron, data.elevAt, look.apronRes as 8 | 9); aprons.set(akey, apron); }
  const to = look.resolution as BoardRes, from = (look.from && look.from !== look.resolution ? look.from : look.resolution) as BoardRes;
  // The densest cell as tall as the highest relief prism (the residents' scale from the two maxima). The manifest's
  // scale first (the key reads the same number); else from the board's own maxima.
  if (look.residentsMatch && data.per1000) look = { ...look, residentsGain: data.per1000 / ((HEIGHT_FULL_M / HEIGHT_FULL_DENSITY) * 1000) };
  else if (look.residentsMatch) {
    const b0 = boardBase(data.grid, apron);
    let eMax = -Infinity, dMax = 0;
    for (const c of data.grid.cells[9]) { if (c.elev !== null && Number.isFinite(c.elev) && !data.grid.holes?.has(c.id)) eMax = Math.max(eMax, c.elev); if (Number.isFinite(c.density)) dMax = Math.max(dMax, c.density!); }
    const top = b0 !== null && Number.isFinite(eMax) ? (eMax - b0) * look.exaggeration : null, hm = heightM(dMax);
    if (top && hm) look = { ...look, residentsGain: top / hm };
  }
  const prisms = boardInstances(data.grid, apron, look, from, to);
  const base = boardBase(data.grid, apron);
  const startCells = data.grid.cells[from], delays = riseDelays(startCells, look);
  const pieces: BoardDraw['pieces'] = [];
  if (look.pieces) for (const res of from === to ? [to] : [from, to]) {
    const cells = data.grid.cells[res], byId = new Map(cells.map((c) => [c.id, c]));
    // A symbol of the starting size rises with its own cell; one of the ending size is there once the board stands.
    const delayOf = res === from ? new Map(startCells.map((c, i) => [c.id, delays[i]])) : null;
    for (const p of boardPieces(cells, data.grid.hex[res], tier.pieces)) pieces.push({ ...p, top: prismHeight(byId.get(p.cell)!, look, base), delay: delayOf?.get(p.cell) ?? 0 });
  }
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, top = 0;
  for (const p of prisms) { x0 = Math.min(x0, p.to.x); x1 = Math.max(x1, p.to.x); y0 = Math.min(y0, p.to.y); y1 = Math.max(y1, p.to.y); top = Math.max(top, p.to.height, p.from.height); }
  const clouds = look.clouds ? boardClouds(place.id, look.cloudCount || tier.clouds, { x0, x1, y0, y1, top: Math.max(top, 600) }) : [];
  // The day's three class colors swapped one for one.
  if (look.classPalette === 'violet') {
    const swap = new Map(CLASS_COLORS.map((c, i) => [c.toLowerCase(), VIOLET_CLASSES[i]]));
    for (const p of prisms) for (const s of [p.from, p.to]) { const v = swap.get(s.color.toLowerCase()); if (v) s.color = v; }
  }
  // The population instead of the access: a populated cell's top in the violet class of its residents per km2; a cell
  // without residents stays hatched. Without the manifest's cuts the classes stay as they were. Null over wrong:
  // without the place's cuts the populated cells show the neutral tone, never the access's classes.
  if (look.colorBy === 'density' && !data.densityBreaks) console.warn('hex board: no hex-pop for', place.id, '- density classes not drawn');
  if (look.colorBy === 'density') {
    const cuts = data.densityBreaks;
    const grayH = look.tray ? TRAY_SEA_OVER - NO_VALUE_DEPTH : look.plinth; // 18:15: a short prism from the floor, its top just under the water
    setBoardDensity(cuts);
    const cellOf = new Map(([7, 8, 9] as const).flatMap((r) => data.grid.cells[r].map((c) => [c.id, c] as const)));
    for (const p of prisms) {
      const c = cellOf.get(p.id);
      // A cell with no value only outlined in gray, a little under the tray's water. 17:33: on the city's
      // limit, gray at the plinth as a cell with no residents; wholly outside, gone.
      if (c?.filler && c.edge) { p.to.color = LOWPOLY_TINTS[0]; p.to.hatch = false; p.to.layer = look.textures ? 0 : -1; p.to.height = grayH; continue; }
      if (c?.filler) { p.to.color = UNKNOWN_COLOR; p.to.hatch = false; p.to.outline = true; p.to.layer = -1; if (look.tray) p.to.height = 1; continue; }
      // A cell with no residents (hatched) a little under the tray's water too. A cell in the city with no residents
      // is flat gray (no hatch, unlit), above the water at the plinth (the populated prisms' foot), not submerged.
      if (!c || !(c.pop > 0)) { if (c) { p.to.color = LOWPOLY_TINTS[0]; p.to.hatch = false; p.to.layer = look.textures ? 0 : -1; p.to.height = grayH; } continue; }
      const d = c.density ?? NaN;
      const k = Number.isFinite(d) && cuts !== null ? classOfCuts(d, cuts) : -1;
      for (const s of [p.from, p.to]) { s.color = k >= 0 ? LOWPOLY_TINTS[k] : look.sideColor; s.hatch = false; if (k >= 0 && look.textures) s.layer = k; }
    }
  }
  const draw: BoardDraw = { prisms, pieces, clouds, from, to, sideColor: look.sideColor, gap: look.gap, cellRise: look.cellRise, opacity: look.opacity };
  if ((look.top !== 'class' || look.tray) && nature) styleBoard(place, data, look, apron, draw, tier.pieces, nature);
  if (look.tray && look.labels !== 'none' && nature) labelBoard(place, data, look, draw, nature);
  return { draw, apron };
}

/** The neighbourhoods with a flag; the city's own flag stands at its center. */
const FLAGGED = ['Mănăștur', 'Gheorgheni', 'Mărăști', 'Grigorescu', 'Zorilor', 'Gruia', 'Someșeni'];
const SIGNED = ['Someșul Mic', 'Nadăș'];
function labelBoard(place: Place, data: Loaded, look: HexBoardLook, draw: BoardDraw, nature: Nature) {
  const shown = draw.prisms.filter((p) => !p.to.hidden);
  const land = shown.filter((p) => p.to.layer !== WATER_LAYER), water = shown.filter((p) => p.to.layer === WATER_LAYER);
  if (!land.length) return;
  const R = land[0].to.radius, d = R * Math.sqrt(3), k = look.labels === 'small' ? 0.6 : 1;
  const nearWater = (p: (typeof land)[number]) => water.some((w) => Math.hypot(w.to.x - p.to.x, w.to.y - p.to.y) < 1.15 * d);
  const used: { x: number; y: number }[] = [];
  const pick = (x: number, y: number, ok: (p: (typeof land)[number]) => boolean = () => true) => {
    let best: (typeof land)[number] | null = null, bd = Infinity;
    for (const p of land) {
      if (!ok(p) || used.some((u) => Math.hypot(u.x - p.to.x, u.y - p.to.y) < 4 * d)) continue;
      const dd = Math.hypot(p.to.x - x, p.to.y - y);
      if (dd < bd) { bd = dd; best = p; }
    }
    if (best) used.push({ x: best.to.x, y: best.to.y });
    return best;
  };
  const labels: BoardLabel[] = [];
  const add = (p: (typeof land)[number] | null, text: string, kind: BoardLabel['kind'], big = 1) => {
    if (p) labels.push({ x: p.to.x, y: p.to.y, top: p.to.height, delay: p.delay, text, kind, mast: (kind === 'flag' ? 4.6 : 2.2) * R * k * big, h: (kind === 'flag' ? 1.7 : 1.15) * R * k * big });
  };
  const [cx, cy] = data.toLocal(place.center[0], place.center[1]);
  add(pick(cx, cy), place.name?.ro ?? 'Cluj-Napoca', 'flag', 1.35);
  for (const name of FLAGGED) {
    const dd = nature.districts.find((x) => x.name === name);
    if (!dd) continue;
    // The flag where the neighbourhood's people live, the residents-weighted middle of its cells; the outline's mean
    // only when no cell with residents is inside.
    let sx = 0, sy = 0, sw = 0;
    for (const c of data.grid.cells[9]) {
      if (c.filler || !(c.pop > 0)) continue;
      const [lng, lat] = data.toLngLat(c.x, c.y);
      if (inPolygon([dd.ring], lng, lat)) { sx += c.x * c.pop; sy += c.y * c.pop; sw += c.pop; }
    }
    if (!(sw > 0)) { sx = 0; sy = 0; sw = 0; for (const [lng, lat] of dd.ring) { const [x, y] = data.toLocal(lng, lat); sx += x; sy += y; sw += 1; } }
    add(pick(sx / sw, sy / sw), name, 'flag');
  }
  for (const name of SIGNED) {
    // The river's vertices on the board, the middle one: the sign on the bank cell nearest it.
    const on: Pt[] = [];
    for (const l of nature.named.filter((x) => x.name === name)) for (const [lng, lat] of l.line) { const q = data.toLocal(lng, lat); if (water.some((w) => Math.hypot(w.to.x - q[0], w.to.y - q[1]) < d)) on.push(q); }
    if (!on.length) continue;
    const mid = on[Math.floor(on.length / 2)];
    add(pick(mid[0], mid[1], nearWater), name, 'sign');
  }
  draw.labels = labels;
  if (look.labels === 'full') for (const p of land) {
    if (!nearWater(p)) continue;
    const rnd = seeded(hashId(`${p.id}|bank`));
    if (rnd() > 0.5) continue;
    for (let i = 0, n = 1 + Math.floor(rnd() * 2); i < n; i++) {
      const a = rnd() * Math.PI * 2, off = 0.5 * R * rnd(), r = 0.11 * R * (0.7 + 0.5 * rnd());
      draw.pieces.push({ kind: 'bankstone', cell: p.id, res: -1, x: p.to.x + off * Math.cos(a), y: p.to.y + off * Math.sin(a), r, h: r * 0.8, turn: rnd() * Math.PI * 2, top: p.to.height, delay: p.delay });
    }
  }
}

/** Per place: each hexagon's water and wood (cached by its centre and size). */
const sitesSeen = new Map<string, Map<string, { water: boolean; wood: number | null }>>();
function siteOf(place: Place, data: Loaded, nature: Nature, x: number, y: number, radius: number, rot: number) {
  let m = sitesSeen.get(place.id);
  if (!m) { m = new Map(); sitesSeen.set(place.id, m); }
  const k = `${Math.round(x)}|${Math.round(y)}|${Math.round(radius)}`;
  let v = m.get(k);
  if (!v) {
    const n = prepared(place, data, nature);
    const pts = samplePoints(x, y, radius, rot).map((q) => data.toLngLat(q.x, q.y));
    // A river is continuous: every hexagon its line crosses (closer to the centre than the inner radius, 0.87 R) is
    // water, so the chain of cells never breaks; a lake needs 40% of the cell.
    const water = (n.lakes.length > 0 && shareIn(n.lakes, pts) >= 0.4) || riverNear(n.rivers, x, y) < 0.87 * radius;
    v = { water, wood: n.woods.length ? shareIn(n.woods, pts) : null };
    m.set(k, v);
  }
  return v;
}
const preps = new Map<string, { lakes: { poly: Pt[][]; b: ReturnType<typeof boxOf> }[]; woods: { poly: Pt[][]; b: ReturnType<typeof boxOf> }[]; rivers: Pt[][] }>();
function prepared(place: Place, data: Loaded, nature: Nature) {
  let p = preps.get(place.id);
  if (!p) {
    p = { lakes: nature.lakes.map((poly) => ({ poly, b: boxOf(poly) })), woods: nature.woods.map((poly) => ({ poly, b: boxOf(poly) })), rivers: nature.rivers.map((l) => l.map(([lng, lat]) => data.toLocal(lng, lat))) };
    preps.set(place.id, p);
  }
  return p;
}

function styleBoard(place: Place, data: Loaded, look: HexBoardLook, apron: ApronCell[], draw: BoardDraw, cap: number, nature: Nature) {
  const grid = data.grid, base = boardBase(grid, apron);
  // The bands on the city's cells and their siblings as before: the cells added for the holes inside the limit are
  // kept out.
  const elevs = [...grid.cells[9].filter((c) => !grid.holes?.has(c.id)).map((c) => c.elev), ...apron.map((a) => a.elev)];
  const edges = bandEdges(elevs);
  let lo = Infinity, hi = -Infinity;
  for (const e of elevs) if (e !== null && Number.isFinite(e)) { lo = Math.min(lo, e); hi = Math.max(hi, e); }
  setBoardBands(edges ? { edges, lo, hi } : null);
  const elevOf = (h: number) => (base === null ? null : base + Math.max(0, h - look.plinth) / look.exaggeration);
  // Generalization, a water cell with no water cell beside it is land (its band's material); a river or a lake reads
  // as water only where it spans at least two cells. The ones dropped are listed in the console.
  const wetKey = (s: PrismState) => `${Math.round(s.x)}|${Math.round(s.y)}`;
  const wet = look.water ? draw.prisms.map((p) => p.to).filter((s) => !s.hidden && siteOf(place, data, nature, s.x, s.y, s.radius, s.rot).water) : [];
  const lone = new Set(wet.filter((a) => !wet.some((b) => b !== a && Math.hypot(a.x - b.x, a.y - b.y) < 1.9 * a.radius)).map(wetKey));
  // It is joined to the bank: the water cell between it and the nearest land becomes sand, if the river stays
  // connected without it; only where no such cell exists is the islet drowned (water). Both listed in the console.
  const city = draw.prisms.map((p) => p.to).filter((s) => !s.hidden);
  const wetNow = new Set(wet.map(wetKey).filter((k) => !lone.has(k)));
  const nbOf = (a: PrismState) => city.filter((b) => b !== a && Math.hypot(a.x - b.x, a.y - b.y) < 1.9 * a.radius);
  const isIslet = (a: PrismState) => { const nb = nbOf(a), w = nb.filter((b) => wetNow.has(wetKey(b))).length; return w >= 5 || (nb.length < 6 && nb.length >= 2 && w === nb.length); };
  const islets = city.filter((a) => !wetNow.has(wetKey(a)) && isIslet(a));
  const isletKeys = new Set(islets.map(wetKey));
  const wetCells = city.filter((s) => wetNow.has(wetKey(s)));
  // The water still connected without cell w: its water neighbours all reached from the first one, around it.
  const connectedWithout = (w: PrismState) => {
    const start = nbOf(w).filter((b) => wetNow.has(wetKey(b)));
    if (start.length <= 1) return true;
    const seen = new Set([wetKey(start[0])]), queue = [start[0]];
    while (queue.length) { const a = queue.pop()!; for (const b of wetCells) { const k = wetKey(b); if (b === w || seen.has(k) || Math.hypot(a.x - b.x, a.y - b.y) >= 1.9 * a.radius) continue; seen.add(k); queue.push(b); } }
    return start.every((b) => seen.has(wetKey(b)));
  };
  const bridge = new Set<string>(), islet = new Set<string>();
  for (const a of islets) {
    const way = nbOf(a).filter((w) => wetNow.has(wetKey(w)) && !bridge.has(wetKey(w)))
      .filter((w) => nbOf(w).some((b) => b !== a && !wetNow.has(wetKey(b)) && !isletKeys.has(wetKey(b))))
      .find((w) => { wetNow.delete(wetKey(w)); const ok = connectedWithout(w); if (!ok) wetNow.add(wetKey(w)); return ok; });
    if (way) bridge.add(wetKey(way)); else islet.add(wetKey(a));
  }
  const ll = (k: string) => { const [x, y] = k.split('|').map(Number); return data.toLngLat(x, y).map((v) => Number(v.toFixed(5))); };
  if (bridge.size) console.info('hex board: islands joined to the bank with sand', [...bridge].map(ll));
  if (islet.size) console.info('hex board: lone land cells drawn as water', [...islet].map(ll));
  if (lone.size) console.info('hex board: lone water cells drawn as land', [...lone].map((k) => { const [x, y] = k.split('|').map(Number); return data.toLngLat(x, y).map((v) => Number(v.toFixed(5))); }));
  const restyle = (s: PrismState): PrismState => {
    if (look.top === 'class') return s;
    const e = elevOf(s.height);
    if (bridge.has(wetKey(s))) return { ...s, color: LOWPOLY_TINTS[1], hatch: false, layer: 1 };
    if (look.water && (islet.has(wetKey(s)) || (!lone.has(wetKey(s)) && siteOf(place, data, nature, s.x, s.y, s.radius, s.rot).water))) return { ...s, height: look.tray ? 1 : look.plinth * 0.85, color: LOWPOLY_TINTS[WATER_LAYER], hatch: false, layer: WATER_LAYER };
    if (look.top === 'gray' || !edges || e === null) return { ...s, color: grayOf(e, lo, hi), hatch: false, layer: -1 };
    const b = bandOf(e, edges);
    return { ...s, color: LOWPOLY_TINTS[b], hatch: false, layer: b };
  };
  // The fade: the start in the style's look, the end the park access as the board's first day draws it (data colors).
  const fade = look.fadeTo === 'class';
  // The fade's end (and the end's second tray): the park access in color, the height the cell's residents, so the
  // hills sink and the dense neighbourhoods rise as the textures go.
  const cell9 = new Map(grid.cells[9].map((c) => [c.id, c]));
  const people = (p: (typeof draw.prisms)[number]) => { const c = cell9.get(p.id); if (c?.filler && look.colorBy === 'density' && look.tray) return c.edge ? TRAY_SEA_OVER - NO_VALUE_DEPTH : 1; if (c && !c.filler && !(c.pop > 0) && look.colorBy === 'density' && look.tray) return TRAY_SEA_OVER - NO_VALUE_DEPTH; return c ? prismHeight({ ...c, res: 9 }, { ...look, heightMode: 'residents' }, base) : look.plinth; };
  draw.prisms = draw.prisms.map((p) => { const from = restyle(p.from); return { ...p, from, to: fade ? { ...p.to, height: people(p), layer: look.colorBy === 'density' ? p.to.layer ?? -1 : -1 } : restyle(p.to) }; });
  draw.style = { textures: look.textures && (look.top === 'bands' || look.colorBy === 'density'), texMeters: look.texMeters, light: look.light, snow: look.snow, lowpoly: true, fade, wave: look.wave };
  if (look.tray) {
    // The tray: centred on the city's cells, its rim a little beyond the farthest one; the water just under the lowest
    // prism's top (the plinth), the wall a little above the water.
    let cx = 0, cy = 0, n = 0, far = 0;
    for (const p of draw.prisms) if (!p.to.hidden) { cx += p.to.x; cy += p.to.y; n += 1; }
    cx /= Math.max(1, n); cy /= Math.max(1, n);
    for (const p of draw.prisms) if (!p.to.hidden) far = Math.max(far, Math.hypot(p.to.x - cx, p.to.y - cy) + p.to.radius);
    const seaTop = look.plinth * 0.66;
    draw.style.globe = { r: far * 1.08, cx, cy, seaTop, wallTop: seaTop + Math.max(8, far * 0.004) };
    const rim = far * 1.08;
    draw.clouds = draw.clouds.map((c, i, all) => {
      const ang = c.turn + (i * 2 * Math.PI) / Math.max(1, all.length), d = rim + c.r * 1.3 + (c.z % 300);
      return { ...c, x: cx + Math.cos(ang) * d, y: cy + Math.sin(ang) * d, z: 120 + (c.z % 200) };
    });
    if (look.twin) {
      // The second tray east of the first, a little apart; a short title over each, on its far rim.
      const r = far * 1.08, ro = typeof document !== 'undefined' && document.documentElement.lang === 'ro';
      draw.style.globe.twin = 2.25 * r; draw.style.globe.align = 6;
      const title = (text: string, tray: number) => ({ x: cx, y: cy + 0.97 * r, top: 0, delay: 0, text, kind: 'sign' as const, mast: 0.2 * r, h: 0.085 * r, tray });
      draw.labels = [title(ro ? 'Eșantionează terenul' : 'Samples the ground', 1), title(ro ? 'Numără oameni' : 'Counts people', 2)];
    }
  }
  if (!(look.forest || look.stones || look.pieces)) { draw.pieces = []; return; }
  const sites: (StyleSite & { top: number; delay: number })[] = [];
  const sizes = draw.from === draw.to ? [draw.to] : [draw.from, draw.to];
  const startCells = grid.cells[draw.from], delays = riseDelays(startCells, look), delayOf = new Map(startCells.map((c, i) => [c.id, delays[i]]));
  for (const res of sizes) {
    const h = grid.hex[res];
    for (const c of grid.cells[res]) {
      const st = siteOf(place, data, nature, c.x, c.y, h.radius, h.rot);
      const top = prismHeight(c, look, base), e = elevOf(top);
      sites.push({ id: c.id, res, x: c.x, y: c.y, radius: h.radius, rot: h.rot, wood: st.wood, water: st.water, band: edges && e !== null ? bandOf(e, edges) : 0, pop: c.filler ? 0 : c.pop, areaKm2: AREA_KM2[res], top, delay: res === draw.from ? delayOf.get(c.id) ?? 0 : 0 });
    }
  }
  const h8 = grid.hex[look.apronRes as BoardRes], last = Math.max(0, look.rise - look.cellRise);
  apron.forEach((c, i) => {
    if (c.under.includes(draw.to)) return;
    const st = siteOf(place, data, nature, c.x, c.y, h8.radius, h8.rot);
    const top = prismHeight({ elev: c.elev, filler: true }, look, base), e = elevOf(top);
    sites.push({ id: `apron-${i}`, res: -1, x: c.x, y: c.y, radius: h8.radius, rot: h8.rot, wood: st.wood, water: st.water, band: edges && e !== null ? bandOf(e, edges) : 0, pop: 0, areaKm2: AREA_KM2[8], top, delay: look.rise > 0 ? last : 0 });
  });
  const byId = new Map(sites.map((s) => [`${s.res}|${s.id}`, s]));
  draw.pieces = stylePieces(sites, look, cap).map((p) => { const s = byId.get(`${p.res}|${p.cell}`)!; return { ...p, top: s.top, delay: s.delay }; });
  // One line, so the bands and what the data put on the board can be read without a capture.
  console.info(`hex board style: ${place.id}, bands ${edges ? edges.join(' / ') : 'none'} m (heights ${Math.round(lo)}-${Math.round(hi)} m), water ${draw.prisms.filter((p) => p.to.layer === WATER_LAYER || p.from.layer === WATER_LAYER).length} prisms, symbols ${draw.pieces.length} (trees ${draw.pieces.filter((p) => p.kind === 'tree').length}, stones ${draw.pieces.filter((p) => p.kind === 'stone').length}, houses ${draw.pieces.filter((p) => p.kind === 'house').length}), lakes ${nature.lakes.length}, rivers ${nature.rivers.length}, woods ${nature.woods.length}`);
}

function drop(m: MLMap) {
  runs.get(m)?.(); runs.delete(m);
  onHexBoardClock(null);
  if (m.getLayer(HEX_BOARD_LAYER)) m.removeLayer(HEX_BOARD_LAYER);
  layers.delete(m); drawn.delete(m);
  trayAlone(m, false);
  setBoardTable(null);
  setBoardBands(null);
  setDay20Caption(null);
}

const keyOf = (place: Place, look: HexBoardLook, level: number) => JSON.stringify([place.id, level, look.resolution, look.from, look.heightMode, look.exaggeration, look.residentsGain, look.residentsMatch, look.sideColor, look.pieces, look.clouds, look.rise, look.cellRise, look.apron, look.apronRes, look.plinth, look.gap, look.quality, look.opacity, look.top, look.textures, look.texMeters, look.water, look.forest, look.stones, look.light, look.snow, look.fadeTo, look.fadeAt, look.fade, look.wave, look.tray, look.cloudCount, look.labels, look.classPalette, look.colorBy, look.twin]);

export async function setHexBoard(m: MLMap, place: Place, theme: Theme, before?: string) {
  const look = hexBoardLook(fxOf(theme));
  const token = {};
  tokens.set(m, token);
  runs.get(m)?.(); runs.delete(m);
  // The open story's own `flags` turn it on in the app's Play, as the export's link does.
  const flagged = (typeof location !== 'undefined' && hexBoardFlagged(location.search)) || storyFlagOn(HEX_BOARD_FLAG);
  if (!look.enabled || !flagged) {
    onHexBoardClock(null);
    hideOrDrop(m, HEX_BOARD_LAYER, 'hexBoard', () => drop(m));
    if (!m.getLayer(HEX_BOARD_LAYER) || m.getLayoutProperty(HEX_BOARD_LAYER, 'visibility') === 'none') setBoardTable(null);
    return;
  }
  const data = await load(place, look.apron);
  if (tokens.get(m) !== token || !m.getStyle()) return;
  if (!data) { console.info(`hex board: ${place.id}, the cells could not be read (source play, layer cells): nothing drawn`); drop(m); return; }
  const nature = look.top !== 'class' || look.labels !== 'none' ? await natureOf(place) : null;
  if (tokens.get(m) !== token || !m.getStyle()) return;
  const level = qualityLevel(m), key = keyOf(place, look, level);
  const { draw, apron } = drawOf(place, data, look, level, nature);
  let has = layers.get(m);
  try {
    if (has && has.place === place.id) {
      if (has.key !== key) { has.layer.set(draw); has.key = key; }
      showKept(m, HEX_BOARD_LAYER);
      if (!m.getLayer(HEX_BOARD_LAYER)) m.addLayer(has.layer, before && m.getLayer(before) ? before : undefined);
    } else {
      if (has) drop(m);
      const { HexBoardLayer } = await import('../three/hex-board-layer');
      if (tokens.get(m) !== token || !m.getStyle()) return;
      const layer = new HexBoardLayer(HEX_BOARD_LAYER, data.centre, draw);
      m.addLayer(layer, before && m.getLayer(before) ? before : undefined);
      has = { layer, key, place: place.id };
      layers.set(m, has);
      // One line in the console, so a board that does not show can be told apart from one that is not there.
      console.info(`hex board: ${place.id}, ${data.grid.cells[9].filter((c) => !c.filler).length} cells + ${data.grid.atoms.filter((a) => a.filler).length} terrain-only parts, apron ${apron.length}, symbols ${draw.pieces.length}, hexagons without terrain ${data.flat}, relief x${look.exaggeration}`);
    }
  } catch (e) { console.info('hex board: could not mount', e instanceof Error ? `${e.message} ${e.stack?.split('\n')[1] ?? ''}` : e); drop(m); return; }
  drawn.set(m, { grid: data.grid, apron, look, draw });
  trayAlone(m, look.tray);
  // The cell-size (MAUP) sentence belongs to the board's first story; the style day's tray changes no cell size.
  if (look.tray) setDay20Caption(null);
  else void parkAccessStats(place).then((st) => { if (tokens.get(m) === token) setDay20Caption(day20Caption(st, look)); });
  setBoardTable({ res: draw.to, rows: { en: boardRows(data.grid, apron, look, draw.to, 'en'), ro: boardRows(data.grid, apron, look, draw.to, 'ro') }, exaggeration: look.exaggeration, heightMode: look.heightMode, palette: look.classPalette });
  const layer = has.layer, end = boardEnd(look);
  const still = prefersReducedMotion() && !exporting();
  const show = (u: number) => layer.phase(boardPhase(look, u, still));
  onHexBoardClock(show);
  const t0 = animSeconds();
  // An export without the clip's clock wired (setHexBoardClock): the frame's own time since the step arrived.
  if (exporting()) { show(hexBoardClock() ?? Math.max(0, animSeconds() - t0)); if (hexBoardClock() !== null) return; }
  let raf = 0, done = false;
  const tick = () => {
    if (done) return;
    const u = hexBoardClock() ?? animSeconds() - t0;
    show(u);
    if (hexBoardClock() !== null || u < end) { raf = requestAnimationFrame(tick); nextFrame(m); } else done = true;
  };
  tick();
  runs.set(m, () => { if (!done) cancelAnimationFrame(raf); done = true; });
}

/** For the checks: the board's numbers on this map (prisms, symbols, draws), null when it is not on. */
export const hexBoardStats = (m: MLMap) => layers.get(m)?.layer.stats() ?? null;

/** The board as it stands at the end of its step, as a GLB (three/model-export.ts toGlb); null when no board is on. */
export async function hexBoardGlb(m: MLMap): Promise<ArrayBuffer | null> {
  const d = drawn.get(m);
  if (!d) return null;
  const [{ hexBoardScene }, { toGlb }] = await Promise.all([import('../three/hex-board-export'), import('../three/model-export')]);
  return toGlb(hexBoardScene(d.draw));
}
