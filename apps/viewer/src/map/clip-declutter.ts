// While a clip plays or exports, the basemap's POI and airport labels and the place's landmarks are hidden, unless the
// story's modules read with them (core/clip-shows.ts `landmarks`); each layer's own visibility comes back after. Also
// the bubbles' label blocks. Only the major roads keep their names, and no label is placed under a card. Loaded only
// when a clip plays or a layer asks for a block, never with the entry.
import type { ExpressionSpecification, FilterSpecification, GeoJSONSource, Map as MLMap } from 'maplibre-gl';
import { moduleLayerHidden } from './style-layers';

const POI_SOURCE_LAYERS = ['poi', 'aerodrome_label'];
const kept = new WeakMap<MLMap, Map<string, unknown>>();

const isPoi = (l: { id: string; type: string; 'source-layer'?: unknown }) => l.id === 'fx:landmarks' || (l.type === 'symbol' && POI_SOURCE_LAYERS.includes(String(l['source-layer'] ?? '')));

/** Returns when the street names are set too (their filters wait for the style spec, loaded once): callers in the app
 *  need not wait, a test does. */
export function setDeclutter(m: MLMap, on: boolean): Promise<void> {
  const style = m.getStyle();
  if (!style) return Promise.resolve();
  let own = kept.get(m);
  if (!own) { own = new Map(); kept.set(m, own); }
  for (const l of style.layers as { id: string; type: string; 'source-layer'?: unknown }[]) {
    if (!isPoi(l)) continue;
    if (on) {
      // A layer the module plan holds hidden is the plan's to show again: its own visibility is shown.
      if (!own.has(l.id)) own.set(l.id, moduleLayerHidden(m, l.id) ? 'visible' : m.getLayoutProperty(l.id, 'visibility') ?? 'visible');
      if (m.getLayoutProperty(l.id, 'visibility') !== 'none') m.setLayoutProperty(l.id, 'visibility', 'none');
    } else if (own.has(l.id)) {
      // Still held hidden by the plan (its module left during the clip): it stays hidden.
      if (!moduleLayerHidden(m, l.id)) m.setLayoutProperty(l.id, 'visibility', own.get(l.id) as 'visible' | 'none');
      own.delete(l.id);
    }
  }
  if (!on) own.clear();
  const names = streetNames(m, on);
  if (!on) shieldCards(m, null);
  return names;
}

/** The roads whose names a clip keeps (OpenMapTiles' `transportation_name` classes): the rest are side streets. */
export const MAJOR_ROADS = ['motorway', 'trunk', 'primary', 'secondary'];
const named = new WeakMap<MLMap, Map<string, { own: unknown; clip: unknown }>>();
/** Each map's latest street-names call: an `on` still waiting for the style spec when the clip has already ended gives up
 *  (else the side streets stayed nameless after the clip). */
const namesCall = new WeakMap<MLMap, number>();
/** The street-name layers' filter with the major roads only (an old-style filter converted to an expression first). */
export function majorOnly(own: unknown, toExpression: (f: FilterSpecification) => unknown): unknown {
  const major = ['match', ['get', 'class'], MAJOR_ROADS, true, false];
  return own ? ['all', toExpression(own as FilterSpecification), major] : major;
}
/** While a clip plays, the basemap's street names of the side streets are left out; each layer's own filter after. */
async function streetNames(m: MLMap, on: boolean) {
  const style = m.getStyle();
  if (!style) return;
  const layers = (style.layers as { id: string; type: string; 'source-layer'?: unknown }[]).filter((l) => l.type === 'symbol' && l['source-layer'] === 'transportation_name');
  if (!layers.length) return;
  const call = (namesCall.get(m) ?? 0) + 1;
  namesCall.set(m, call);
  let kept = named.get(m);
  if (!kept) { kept = new Map(); named.set(m, kept); }
  const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
  if (on) {
    const spec = await import('@maplibre/maplibre-gl-style-spec');
    if (namesCall.get(m) !== call) return;
    const toExpression = (f: FilterSpecification) => (spec.expression.isExpressionFilter(f) ? f : spec.convertFilter(f));
    for (const l of layers) {
      if (!m.getLayer(l.id)) continue;
      const now = m.getFilter(l.id), k = kept.get(l.id);
      if (k && same(now, k.clip)) continue;
      const clip = majorOnly(now, toExpression);
      kept.set(l.id, { own: now, clip });
      m.setFilter(l.id, clip as FilterSpecification);
    }
  } else {
    for (const l of layers) {
      const k = kept.get(l.id);
      if (k && m.getLayer(l.id) && same(m.getFilter(l.id), k.clip)) m.setFilter(l.id, (k.own ?? null) as FilterSpecification | null);
    }
    kept.clear();
  }
}

/** A card's box on the map, in the map's own CSS pixels. */
export interface Box { x: number; y: number; w: number; h: number }
/** The squares (centre, side in px) that cover the cards' boxes, each made larger where the pitched view would draw it
 *  smaller (MapLibre scales a screen-aligned symbol by 0.5 + 0.5 x the camera's distance to the centre over its
 *  distance to the symbol; its camera stands 1.5 heights from the centre), with a tenth more for the labels' own
 *  padding; none above the horizon. Pure. */
export function shieldSquares(boxes: Box[], height: number, pitch: number): { x: number; y: number; size: number }[] {
  const out: { x: number; y: number; size: number }[] = [];
  const f = 1.5 * height, th = (pitch * Math.PI) / 180;
  for (const b of boxes) {
    if (b.w < 1 || b.h < 1) continue;
    // Cells as near square as the box allows (at most 96 px), so no square reaches far past the box.
    const short = Math.min(b.w, b.h), cell = short / Math.ceil(short / 96);
    const nx = Math.max(1, Math.round(b.w / cell)), ny = Math.max(1, Math.round(b.h / cell));
    const sx = b.w / nx, sy = b.h / ny, s = Math.max(sx, sy);
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
      const x = b.x + sx * (i + 0.5), y = b.y + sy * (j + 0.5);
      const a = Math.atan((y - height / 2) / f), c = Math.cos(th - a);
      if (c <= 0.02) continue;
      const ratio = 0.5 + 0.5 * (c / (Math.cos(th) * Math.cos(a)));
      out.push({ x, y, size: (s * 1.1) / ratio });
    }
  }
  return out;
}

/** The clip's card boxes as invisible squares in the label
 *  collision, above every label layer (placed first, so a label that would land under a card is left out). Updated
 *  when the boxes or the camera change; null takes them away. */
const SHIELD = 'od:cards:block';
const shieldAt = new WeakMap<MLMap, string>();
export function shieldCards(m: MLMap, boxes: Box[] | null) {
  if (!m.getStyle()) return;
  if (!boxes?.length) {
    if (!shieldAt.has(m)) return;
    if (m.getLayer(SHIELD)) m.removeLayer(SHIELD);
    if (m.getSource(SHIELD)) m.removeSource(SHIELD);
    shieldAt.delete(m);
    return;
  }
  const c = m.getCenter(), key = `${c.lng.toFixed(7)},${c.lat.toFixed(7)},${m.getZoom().toFixed(4)},${m.getBearing().toFixed(3)},${m.getPitch().toFixed(3)}|${boxes.map((b) => [b.x, b.y, b.w, b.h].map(Math.round).join(',')).join(';')}`;
  if (shieldAt.get(m) === key && m.getLayer(SHIELD)) return;
  shieldAt.set(m, key);
  const features = shieldSquares(boxes, m.getContainer().clientHeight, m.getPitch()).map((q) => {
    const at = m.unproject([q.x, q.y]);
    return { type: 'Feature' as const, properties: { s: q.size / 32 }, geometry: { type: 'Point' as const, coordinates: [at.lng, at.lat] } };
  });
  const data = { type: 'FeatureCollection' as const, features };
  const src = m.getSource(SHIELD) as GeoJSONSource | undefined;
  if (src) src.setData(data); else m.addSource(SHIELD, { type: 'geojson', data });
  if (!m.hasImage(BLANK)) m.addImage(BLANK, { width: 32, height: 32, data: new Uint8Array(32 * 32 * 4) });
  if (!m.getLayer(SHIELD)) m.addLayer({
    id: SHIELD, type: 'symbol', source: SHIELD,
    layout: { 'icon-image': BLANK, 'icon-size': ['get', 's'], 'icon-allow-overlap': true, 'icon-ignore-placement': false, 'icon-padding': 0, 'icon-pitch-alignment': 'viewport', 'icon-rotation-alignment': 'viewport' },
    paint: { 'icon-opacity': 0 },
  });
  const order = m.getStyle().layers;
  if (order[order.length - 1]?.id !== SHIELD) m.moveLayer(SHIELD);
}

/** A circle layer marked `od:block-labels` gets an
 *  invisible twin, a transparent icon the size of each circle, which takes part in the label collision; the twins sit
 *  above every label layer, so they are placed first and the labels that would land on a bubble are left out. */
const BLANK = 'od-blank';
export function labelBlock(m: MLMap, spec: { id: string; type: string; source?: unknown; 'source-layer'?: string; filter?: unknown; minzoom?: number; maxzoom?: number; paint?: Record<string, unknown>; metadata?: unknown }) {
  if (spec.type !== 'circle' || !(spec.metadata as Record<string, unknown> | undefined)?.['od:block-labels']) return;
  const radius = spec.paint?.['circle-radius'] ?? 5;
  // An icon's size cannot nest a zoom curve: a radius by zoom becomes the same curve of sizes, its outputs plain
  // numbers (the circle's ring and 2 px round it kept).
  const size = blockSize(radius, spec.paint?.['circle-stroke-width']);
  if (size === null) return;
  if (!m.hasImage(BLANK)) m.addImage(BLANK, { width: 32, height: 32, data: new Uint8Array(32 * 32 * 4) });
  const id = `${spec.id}:block`;
  if (m.getLayer(id)) m.removeLayer(id);
  m.addLayer({
    id, type: 'symbol', source: spec.source as string, ...(spec['source-layer'] ? { 'source-layer': spec['source-layer'] } : {}),
    ...(spec.filter ? { filter: spec.filter as ExpressionSpecification } : {}), ...(spec.minzoom !== undefined ? { minzoom: spec.minzoom } : {}), ...(spec.maxzoom !== undefined ? { maxzoom: spec.maxzoom } : {}),
    layout: { 'icon-image': BLANK, 'icon-size': size as never, 'icon-allow-overlap': true, 'icon-ignore-placement': false },
    paint: { 'icon-opacity': 0 },
  });
}
/** The twin's icon size (the 32 px blank) for a circle's radius: a number, a data expression, or a zoom curve of numbers
 *  (its outputs turned to sizes, `stroke` and 2 px added round the circle); null for a zoom curve it cannot read. */
export function blockSize(radius: unknown, stroke?: unknown): unknown {
  const pad = (typeof stroke === 'number' ? stroke : 0) + 2;
  if (typeof radius === 'number') return (2 * (radius + pad)) / 32;
  if (Array.isArray(radius) && radius[0] === 'interpolate' && JSON.stringify(radius[2]) === '["zoom"]') {
    const out = [...radius];
    for (let i = 4; i < out.length; i += 2) { if (typeof out[i] !== 'number') return null; out[i] = (2 * ((out[i] as number) + pad)) / 32; }
    return out;
  }
  if (JSON.stringify(radius).includes('"zoom"')) return null;
  // A data-driven radius as before, no ring added.
  return ['/', ['*', 2, radius], 32];
}
/** The twins back on top (after a label layer was added above them). */
export function raiseLabelBlocks(m: MLMap) {
  for (const l of m.getStyle().layers) if (l.id.endsWith(':block')) m.moveLayer(l.id);
}


/** The scene's quiet map while a clip plays (core/clip-map.ts): the
 *  basemap's lines and fills dimmed (the water kept), the relief's shading off, the labels cut to what the scene needs.
 *  Each layer's own value comes back with the next scene's or when the clip ends (null). */
const quieted = new WeakMap<MLMap, Map<string, { prop: string; own: unknown } | { vis: unknown }>>();
const OPACITY: Record<string, string> = { line: 'line-opacity', fill: 'fill-opacity', 'fill-extrusion': 'fill-extrusion-opacity' };
const KEEP_FULL = ['water', 'waterway'];
const OURS_OPACITY: Record<string, string> = { ...OPACITY, circle: 'circle-opacity' };
/** The labels that ARE the
 *  step's data stay under `labels: 'nothing'` (the cartogram's, the road's landmark). */
export const DATA_LABELS = ['fx:dorling-label', 'fx:main-road-landmark'];
export function quietMap(m: MLMap, q: import('../core/clip-map').ClipMap | null, scale: (own: unknown, k: number) => unknown) {
  const style = m.getStyle();
  if (!style) return;
  let own = quieted.get(m);
  if (!own) { own = new Map(); quieted.set(m, own); }
  // Back to the map's own first, then this scene's quiet over it.
  for (const [id, v] of own) {
    if (!m.getLayer(id)) continue;
    if ('prop' in v) m.setPaintProperty(id, v.prop as never, v.own as never); else m.setLayoutProperty(id, 'visibility', v.vis as 'visible' | 'none');
  }
  own.clear();
  if (!q) return;
  const hide = (id: string) => { if (!own!.has(id)) own!.set(id, { vis: m.getLayoutProperty(id, 'visibility') ?? 'visible' }); m.setLayoutProperty(id, 'visibility', 'none'); };
  for (const l of style.layers as { id: string; type: string; 'source-layer'?: string }[]) {
    const src = l['source-layer'];
    if (q.relief === false && l.type === 'hillshade') hide(l.id);
    // 'nothing' takes our own label layers off
    // too (the neighbourhood boxes, the engraving's numbered landmarks), the country border kept.
    if (q.labels === 'nothing' && l.type === 'symbol' && !l.id.startsWith('fx:country-border') && !DATA_LABELS.includes(l.id)) { hide(l.id); continue; }
    // No extruded volume on any step. By opacity, not visibility: a source whose layers are all hidden loads no tiles,
    // and the drawing reads the buildings from this source (today's patches were 0 when the layer was hidden). The
    // base map's own buildings off, ours (fx:, od:) kept; the source keeps loading for its other layers.
    if (q.buildings === false && src === 'building' && !l.id.startsWith('fx:') && !l.id.startsWith('od:')) { hide(l.id); continue; }
    if (q.extrusions === false && l.type === 'fill-extrusion') { if (!own.has(l.id)) own.set(l.id, { prop: 'fill-extrusion-opacity', own: m.getPaintProperty(l.id, 'fill-extrusion-opacity' as never) }); m.setPaintProperty(l.id, 'fill-extrusion-opacity' as never, 0 as never); continue; }
    if (q.ours !== undefined && q.ours < 1 && l.id.startsWith('od:')) {
      const op = OURS_OPACITY[l.type];
      if (op) { const was = m.getPaintProperty(l.id, op as never); own.set(l.id, { prop: op, own: was }); m.setPaintProperty(l.id, op as never, scale(was ?? 1, q.ours) as never); }
      continue;
    }
    if (!src || l.id.startsWith('fx:') || l.id.startsWith('od:') || l.id.startsWith('three:')) continue;
    const prop = OPACITY[l.type];
    if (prop && q.basemap !== undefined && q.basemap < 1 && !KEEP_FULL.includes(src)) {
      const was = m.getPaintProperty(l.id, prop as never);
      own.set(l.id, { prop, own: was });
      m.setPaintProperty(l.id, prop as never, scale(was, q.basemap) as never);
    }
    if (l.type === 'symbol' && q.labels && q.labels !== 'major') {
      const keep = q.labels === 'places' && (src === 'place' || src === 'water_name');
      if (!keep) hide(l.id);
    }
  }
}
