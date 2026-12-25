// The small opt-in layers of the low-cost lot, switched by their own fx blocks, off by default, so the
// shared registry (core/fx.ts) needs no entry for them. Called once from the layer chain (map/three-layers.ts).
import type { Map as MLMap } from 'maplibre-gl';
import { focusColorExpression, focusRadiusOf } from '../core/focus-radius';
import { parseHex } from '../core/color';
import { dataUrl } from '@orizont3d/data/data';
import { glassOf, glassPixels } from '../core/edge-glass';
import { gridCageOf } from '../core/grid-cage';
import { asanohaSvg, kumikoOf } from '../core/kumiko';
import { obliqueProfiles, planObliqueOf } from '../core/plan-oblique';
import type { Place, Theme } from '../core/types';
import type { GridCageLayer } from '../three/grid-cage-layer';

const cages = new WeakMap<MLMap, GridCageLayer>();

/** The 3D reference grid, while `fx.gridCage.enabled` is on. */
export async function setGridCage(m: MLMap, theme: Theme, before?: string) {
  const look = gridCageOf(theme.fx), has = cages.get(m);
  if (!look.enabled) { if (has && m.getLayer('three:grid-cage')) m.removeLayer('three:grid-cage'); cages.delete(m); return; }
  if (has) { has.setLook(look); if (!m.getLayer('three:grid-cage')) m.addLayer(has, before); return; }
  const { GridCageLayer } = await import('../three/grid-cage-layer');
  if (cages.get(m) || !m.getStyle()) return;
  const layer = new GridCageLayer(look);
  m.addLayer(layer, before);
  cages.set(m, layer);
}

const FOCUS = 'fx:focus-radius';
const focusOff = new WeakMap<MLMap, () => void>();

/** The buildings within `radius` (+ `feather`) of the cursor drawn again in the accent over the city's own
 *  extrusion, fading to the dim colour at the edge; updated as the cursor moves (at most every 60 ms). Off unless
 *  `fx.focusRadius.enabled`. The rest of the city is not dimmed (the base layer is left alone). */
export function setFocusRadius(m: MLMap, place: Place, theme: Theme, before?: string) {
  focusOff.get(m)?.();
  focusOff.delete(m);
  const look = focusRadiusOf(theme.fx), source = `${place.id}/buildings`;
  if (!look.enabled || !m.getSource(source)) { if (m.getLayer(FOCUS)) m.removeLayer(FOCUS); return; }
  const far = look.radius + Math.max(look.feather, 1), centre = m.getCenter();
  const at = (p: [number, number]) => ['<=', ['distance', { type: 'Point', coordinates: p }], far] as never;
  if (!m.getLayer(FOCUS)) {
    m.addLayer({ id: FOCUS, type: 'fill-extrusion', source, 'source-layer': 'buildings', filter: at([centre.lng, centre.lat]),
      paint: { 'fill-extrusion-color': focusColorExpression([centre.lng, centre.lat], look) as never, 'fill-extrusion-height': ['+', ['coalesce', ['get', 'h'], 0], 0.2] as never, 'fill-extrusion-base': 0, 'fill-extrusion-opacity': 1, 'fill-extrusion-vertical-gradient': false } },
      m.getLayer('three:city') ? 'three:city' : before);
  }
  let last = 0;
  const move = (e: { lngLat: { lng: number; lat: number }; originalEvent?: { timeStamp: number } }) => {
    const now = e.originalEvent?.timeStamp ?? last + 61; // the pointer event's own stamp: no wall-clock read in a render path
    if (now - last < 60 || !m.getLayer(FOCUS)) return;
    last = now;
    const p: [number, number] = [e.lngLat.lng, e.lngLat.lat];
    m.setFilter(FOCUS, at(p));
    m.setPaintProperty(FOCUS, 'fill-extrusion-color', focusColorExpression(p, look) as never);
  };
  m.on('mousemove', move);
  focusOff.set(m, () => m.off('mousemove', move));
}

const OBL = 'fx:plan-oblique';
const oblOff = new WeakMap<MLMap, () => void>();

/** Plan oblique relief as profile lines, each lifted north by the terrain height under it, northern profiles
 *  first so a nearer ridge covers a farther one (fill = the ground colour, outline = the ink). Needs 3D terrain
 *  (heights from queryTerrainElevation); best at pitch 0. Redrawn when the map comes to rest. Off unless
 *  `fx.planOblique.enabled`. Heights not loaded yet leave the profile flat (no data is not faked). */
export function setPlanOblique(m: MLMap, theme: Theme, before?: string) {
  oblOff.get(m)?.();
  oblOff.delete(m);
  const look = planObliqueOf(theme.fx);
  if (!look.enabled) { for (const id of [OBL]) if (m.getLayer(id)) m.removeLayer(id); if (m.getSource(OBL)) m.removeSource(OBL); return; }
  if (!m.getSource(OBL)) m.addSource(OBL, { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
  if (!m.getLayer(OBL)) m.addLayer({ id: OBL, type: 'fill', source: OBL, paint: { 'fill-color': look.fill, 'fill-outline-color': look.line, 'fill-opacity': 1 } }, before);
  const draw = () => {
    const b = m.getBounds(), box: [number, number, number, number] = [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()];
    const rings = obliqueProfiles(box, (lng, lat) => { const h = m.queryTerrainElevation?.([lng, lat]); return typeof h === 'number' ? h : NaN; }, look);
    (m.getSource(OBL) as import('maplibre-gl').GeoJSONSource | undefined)?.setData({ type: 'FeatureCollection', features: rings.map((r) => ({ type: 'Feature' as const, properties: {}, geometry: { type: 'Polygon' as const, coordinates: [r] } })) });
  };
  // redraw when the view rests, and once more when its terrain tiles have come (a redraw per idle would loop: setData ends in an idle)
  const again = () => { draw(); m.once('idle', draw); };
  m.on('moveend', again);
  oblOff.set(m, () => { m.off('moveend', again); m.off('idle', draw); });
  again();
}

const KUM = 'fx:kumiko', KUM_IMG = 'fx:kumiko-tile';

/** The asanoha lattice as a faint repeating pattern over the map's ground, under the roads. Off unless
 *  `fx.kumiko.enabled`. The tile is one hexagon row pair, drawn in the browser from core/kumiko.ts. */
export async function setKumiko(m: MLMap, theme: Theme, before?: string) {
  const look = kumikoOf(theme.fx);
  if (!look.enabled) { if (m.getLayer(KUM)) m.removeLayer(KUM); if (m.hasImage(KUM_IMG)) m.removeImage(KUM_IMG); return; }
  if (m.getLayer(KUM)) { m.setPaintProperty(KUM, 'background-opacity', look.opacity); return; }
  // a seamless tile: two rows of one hexagon wide, a pair of cells (width sqrt(3) * s, height 3 * s)
  const s = look.size, w = Math.round(s * Math.sqrt(3)), h = Math.round(s * 3);
  const svg = asanohaSvg(1, 2, s, look.color, 'none');
  const img = new Image(w * 2, h * 2);
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await img.decode().catch(() => undefined);
  if (!m.getStyle() || m.getLayer(KUM)) return;
  const c = document.createElement('canvas');
  c.width = w * 2; c.height = h * 2;
  const g = c.getContext('2d');
  if (!g || !img.complete) return;
  g.drawImage(img, 0, 0, c.width, c.height);
  if (!m.hasImage(KUM_IMG)) m.addImage(KUM_IMG, g.getImageData(0, 0, c.width, c.height), { pixelRatio: 2 });
  const first = m.getStyle().layers.find((l) => l.id !== 'background' && l.type !== 'background')?.id;
  m.addLayer({ id: KUM, type: 'background', paint: { 'background-pattern': KUM_IMG, 'background-opacity': look.opacity } }, first ?? before);
}

const GLASS_PREFIX = 'fx:glass-';

/** Each polygon of `fx.stainedGlass.src` filled in bands by the distance from its edge, like leaded glass: one
 *  small canvas image per polygon (at most 80 polygons, 192 px on the long side). Off unless `enabled` and `src`. */
export async function setStainedGlass(m: MLMap, theme: Theme, before?: string) {
  for (const l of m.getStyle()?.layers ?? []) if (l.id.startsWith(GLASS_PREFIX)) { m.removeLayer(l.id); if (m.getSource(l.id)) m.removeSource(l.id); }
  const look = glassOf(theme.fx);
  if (!look.enabled || !look.src) return;
  const colours = (look.colours.length ? look.colours : theme.palette.ramp).map((c) => parseHex(c)).filter((c): c is [number, number, number] => !!c);
  if (!colours.length) return;
  const gj = (await (await fetch(dataUrl(look.src))).json()) as GeoJSON.FeatureCollection;
  if (!m.getStyle()) return;
  const feats = gj.features.filter((f) => f.geometry && (f.geometry.type === 'Polygon' || f.geometry.type === 'MultiPolygon')).slice(0, 80);
  feats.forEach((f, i) => {
    const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : (f.geometry as GeoJSON.MultiPolygon).coordinates;
    const ring = polys.map((p) => p[0]).sort((a, b) => b.length - a.length)[0] as [number, number][]; // the biggest outer ring
    if (!ring || ring.length < 4) return;
    const xs = ring.map((p) => p[0]), ys = ring.map((p) => p[1]), box: [number, number, number, number] = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
    const ratio = ((box[2] - box[0]) * Math.cos((((box[1] + box[3]) / 2) * Math.PI) / 180)) / Math.max(box[3] - box[1], 1e-9);
    const w = ratio >= 1 ? 192 : Math.max(8, Math.round(192 * ratio)), h = ratio >= 1 ? Math.max(8, Math.round(192 / ratio)) : 192;
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d');
    if (!g) return;
    g.putImageData(new ImageData(new Uint8ClampedArray(glassPixels(ring, box, w, h, look.bandM, colours)), w, h), 0, 0);
    const id = `${GLASS_PREFIX}${i}`;
    m.addSource(id, { type: 'image', url: c.toDataURL('image/png'), coordinates: [[box[0], box[3]], [box[2], box[3]], [box[2], box[1]], [box[0], box[1]]] });
    m.addLayer({ id, type: 'raster', source: id, paint: { 'raster-opacity': look.opacity, 'raster-fade-duration': 0 } }, before);
  });
}

export function setLowcostB(m: MLMap, place: Place, theme: Theme, before?: string) {
  setFocusRadius(m, place, theme, before);
  setPlanOblique(m, theme, before);
  void setKumiko(m, theme, before);
  void setStainedGlass(m, theme, before);
  return setGridCage(m, theme, before);
}
