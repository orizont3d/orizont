// The buildings the estimated water reaches turn cyan WHEN it reaches them, scenario by scenario. The footprints and
// the first scenario that touches each (the official extent, smoothed) come from the pipeline (sources/flood_scene.py
// -> data/<place>/flood-scene.geojson), each 0.4 m wider and taller than the building so the cyan shell wraps it
// without fighting its walls. The clock is the rising water's (fx.waterMirror .extent.cycle): a scenario's buildings
// show once its water has risen half way. Off on every other step.
import type { Map as MLMap } from 'maplibre-gl';
import { dataUrl } from '@orizont3d/data/data';
import { fxOf } from '../core/fx';
import { extentAt, officialFloodClock, type WaterExtent } from '../core/official-flood';
import type { Place, Theme } from '../core/types';

export const HIT_LAYER = 'fx:flood-scene-hit', HIT_SOURCE = 'fx:flood-scene';
export const HIT_COLOR = '#00e5ff';
export interface FloodSceneHitLook { enabled: boolean; color?: string; /** false = no cyan buildings */ fill?: boolean; /** A white foam ring at the foot of the buildings the water reaches */ foam?: boolean;
  /** The part of each reached building under the water's level, a wet shell of the water's colour from the ground up to
   * the level */
  wet?: boolean; wetColor?: string; wetOpacity?: number;
  /** A cyan outline round the footprint of each reached building */
  edge?: boolean;
  /** the cyan shell's opacity, 0..1 */
  fillOpacity?: number;
  /** The shell in the legend's colour of the scenario that first reaches the building (10, 100, 1000) */
  byScenario?: Record<string, string>;
  /** The reached buildings as a coloured wireframe (three/flood-wire-layer.ts) in the scenario's colour */
  wire?: boolean; wireCentre?: [number, number];
  /** The smoothed extents as coloured bands under the water, each in its legend blue, shown as the water reaches it */
  bands?: Record<string, string>; bandOpacity?: number;
  bank?: boolean }
export const BAND_LAYER = (rp: number) => `fx:flood-scene-band-${rp}`;
export const BANK_LINE = (rp: number) => `fx:flood-scene-bank-${rp}`;
export const FOAM_LAYER = 'fx:flood-scene-foam', WET_LAYER = 'fx:flood-scene-wet', EDGE_LAYER = 'fx:flood-scene-edge';

/** The scenarios whose buildings show at this moment: the earlier ones, and the current one once half risen. Pure. */
export function reachedRp(ext: Pick<WaterExtent, 'rp' | 'cycle'>, t: number | null): number {
  const c = ext.cycle;
  if (!c) return ext.rp;
  const { rp, lift } = extentAt(ext, t);
  const prev = rp === 10 ? 0 : rp === 100 ? c.depthM[10] : c.depthM[100];
  const half = c.fromPrev ? prev + (c.depthM[rp] - prev) / 2 : c.depthM[rp] / 2;
  if (lift >= half) return rp;
  return rp === 10 ? 0 : rp === 100 ? 10 : 100;
}

const ticks = new WeakMap<MLMap, () => void>();

export function setFloodSceneHit(m: MLMap, place: Place, theme: Theme, before?: string) {
  const fx = fxOf(theme) as unknown as { floodSceneHit?: FloodSceneHitLook; waterMirror?: { extent?: WaterExtent } };
  const look = fx.floodSceneHit, ext = fx.waterMirror?.extent;
  const old = ticks.get(m);
  if (old) { m.off('render', old); ticks.delete(m); }
  if (!look?.enabled || !ext) { for (const l of [HIT_LAYER, FOAM_LAYER, WET_LAYER, EDGE_LAYER, 'three:flood-wire', BAND_LAYER(10), BAND_LAYER(100), BAND_LAYER(1000), BANK_LINE(10), BANK_LINE(100), BANK_LINE(1000)]) if (m.getLayer(l)) m.removeLayer(l); wireOf.delete(m); if (m.getSource(HIT_SOURCE)) m.removeSource(HIT_SOURCE); return; }
  if (!m.getSource(HIT_SOURCE)) m.addSource(HIT_SOURCE, { type: 'geojson', data: dataUrl(`data/${place.id}/flood-scene.geojson`) });
  // the bands: the widest scenario first, the narrower ones over it (F1000, F100, F10), under the water
  if (look.bands) for (const rp of [1000, 100, 10]) if (!m.getLayer(BAND_LAYER(rp))) m.addLayer({ id: BAND_LAYER(rp), type: 'fill', source: HIT_SOURCE,
    filter: ['all', ['==', ['get', 'kind'], 'extent'], ['==', ['get', 'rp'], rp]], layout: { visibility: 'none' },
    paint: { 'fill-color': look.bands[String(rp)] ?? HIT_COLOR, 'fill-opacity': look.bandOpacity ?? 0.6, 'fill-antialias': true } }, before);
  if (look.bank) for (const rp of [1000, 100, 10]) if (!m.getLayer(BANK_LINE(rp))) m.addLayer({ id: BANK_LINE(rp), type: 'line', source: HIT_SOURCE,
    filter: ['all', ['==', ['get', 'kind'], 'extent'], ['==', ['get', 'rp'], rp]], layout: { visibility: 'none', 'line-join': 'round' },
    paint: { 'line-color': '#2b2620', 'line-opacity': 0.45, 'line-width': ['interpolate', ['exponential', 1.6], ['zoom'], 15, 2, 18, 7] as never, 'line-blur': ['interpolate', ['linear'], ['zoom'], 15, 2, 18, 6] as never } }, before);
  if (look.wet && !m.getLayer(WET_LAYER)) m.addLayer({ id: WET_LAYER, type: 'fill-extrusion', source: HIT_SOURCE, filter: ['all', ['==', ['get', 'kind'], 'building'], ['!=', ['get', 'ground_m'], null], ['<=', ['get', 'rp'], 0]],
    paint: { 'fill-extrusion-color': look.wetColor ?? '#2f5f6b', 'fill-extrusion-base': 0, 'fill-extrusion-height': 0, 'fill-extrusion-opacity': look.wetOpacity ?? 0.6, 'fill-extrusion-vertical-gradient': false } }, before);
  // the cyan highlight: a band at the waterline on each reached building's walls (an outline on the ground hid behind
  // the walls), rising with the water
  if (look.edge && !m.getLayer(EDGE_LAYER)) m.addLayer({ id: EDGE_LAYER, type: 'fill-extrusion', source: HIT_SOURCE, filter: ['all', ['==', ['get', 'kind'], 'building'], ['!=', ['get', 'ground_m'], null], ['<=', ['get', 'rp'], 0]],
    paint: { 'fill-extrusion-color': look.color ?? HIT_COLOR, 'fill-extrusion-base': 0, 'fill-extrusion-height': 0, 'fill-extrusion-opacity': 0.95, 'fill-extrusion-vertical-gradient': false } }, before);
  if (look.foam && !m.getLayer(FOAM_LAYER)) m.addLayer({ id: FOAM_LAYER, type: 'line', source: HIT_SOURCE, filter: ['all', ['==', ['get', 'kind'], 'building'], ['<=', ['get', 'rp'], 0]],
    paint: { 'line-color': '#f4f8fa', 'line-width': ['interpolate', ['exponential', 1.6], ['zoom'], 15, 1, 18, 4] as never, 'line-blur': 1.5, 'line-opacity': 0.85 } }, before);
  if (look.fill !== false && !m.getLayer(HIT_LAYER)) m.addLayer({ id: HIT_LAYER, type: 'fill-extrusion', source: HIT_SOURCE, filter: ['all', ['==', ['get', 'kind'], 'building'], ['<=', ['get', 'rp'], 0]],
    paint: { 'fill-extrusion-color': (look.byScenario ? ['match', ['get', 'rp'], 10, look.byScenario['10'] ?? HIT_COLOR, 100, look.byScenario['100'] ?? HIT_COLOR, 1000, look.byScenario['1000'] ?? HIT_COLOR, look.color ?? HIT_COLOR] : look.color ?? HIT_COLOR) as never, 'fill-extrusion-height': ['get', 'h'], 'fill-extrusion-base': 0, 'fill-extrusion-opacity': look.fillOpacity ?? 0.85, 'fill-extrusion-vertical-gradient': false } }, before);
  let shown = -1, wetLevel = -1;
  const tick = () => {
    const r = reachedRp(ext, officialFloodClock());
    // the wet shell's height: the water's level over each building's ground, times the terrain's exaggeration (the
    // water is drawn on the exaggerated terrain), never above the building
    if ((look.wet || look.edge) && ext.flatAt != null && (m.getLayer(WET_LAYER) || m.getLayer(EDGE_LAYER))) {
      const level = ext.flatAt + extentAt(ext, officialFloodClock()).lift, exag = m.getTerrain()?.exaggeration ?? 1;
      if (Math.abs(level - wetLevel) > 0.02) {
        wetLevel = level;
        if (m.getLayer(WET_LAYER)) m.setPaintProperty(WET_LAYER, 'fill-extrusion-height-transition' as never, { duration: 0, delay: 0 } as never);
        if (m.getLayer(WET_LAYER)) m.setPaintProperty(WET_LAYER, 'fill-extrusion-height', ['min', ['get', 'h'], ['max', 0, ['*', exag, ['-', level, ['to-number', ['get', 'ground_m'], 9999]]]]] as never);
        if (m.getLayer(EDGE_LAYER)) {
          const top = ['min', ['+', ['get', 'h'], 0.4], ['max', 0, ['*', exag, ['-', level, ['to-number', ['get', 'ground_m'], 9999]]]]];
          m.setPaintProperty(EDGE_LAYER, 'fill-extrusion-height-transition' as never, { duration: 0, delay: 0 } as never);
          m.setPaintProperty(EDGE_LAYER, 'fill-extrusion-base-transition' as never, { duration: 0, delay: 0 } as never);
          m.setPaintProperty(EDGE_LAYER, 'fill-extrusion-height', ['+', top, 0.05] as never);
          m.setPaintProperty(EDGE_LAYER, 'fill-extrusion-base', ['max', 0, ['-', top, 0.4]] as never);
        }
      }
    }
    if (look.bank) for (const rp of [10, 100, 1000]) if (m.getLayer(BANK_LINE(rp))) { const v = rp === r ? 'visible' : 'none'; if (m.getLayoutProperty(BANK_LINE(rp), 'visibility') !== v) m.setLayoutProperty(BANK_LINE(rp), 'visibility', v); }
    if (look.bands) for (const rp of [10, 100, 1000]) if (m.getLayer(BAND_LAYER(rp))) { const v = rp <= r ? 'visible' : 'none'; if (m.getLayoutProperty(BAND_LAYER(rp), 'visibility') !== v) m.setLayoutProperty(BAND_LAYER(rp), 'visibility', v); }
    (wireOf.get(m) as { setReached?: (r: number) => void } | undefined)?.setReached?.(r);
    if (r !== shown) { shown = r; if (m.getLayer(HIT_LAYER)) m.setFilter(HIT_LAYER, ['all', ['==', ['get', 'kind'], 'building'], ['<=', ['get', 'rp'], r]]); if (m.getLayer(EDGE_LAYER)) m.setFilter(EDGE_LAYER, ['all', ['==', ['get', 'kind'], 'building'], ['!=', ['get', 'ground_m'], null], ['<=', ['get', 'rp'], r]]); if (m.getLayer(FOAM_LAYER)) m.setFilter(FOAM_LAYER, ['all', ['==', ['get', 'kind'], 'building'], ['<=', ['get', 'rp'], r]]); if (m.getLayer(WET_LAYER)) m.setFilter(WET_LAYER, ['all', ['==', ['get', 'kind'], 'building'], ['!=', ['get', 'ground_m'], null], ['<=', ['get', 'rp'], r]]); }
  };
  if (look.wire && !m.getLayer('three:flood-wire')) void addWire(m, place.id, look, before);
  ticks.set(m, tick); m.on('render', tick); tick();
}

const wireOf = new WeakMap<MLMap, unknown>();
async function addWire(m: MLMap, placeId: string, look: FloodSceneHitLook, before?: string) {
  const fc = await fetch(dataUrl(`data/${placeId}/flood-scene.geojson`)).then((r) => (r.ok ? r.json() : null)).catch(() => null) as { features: { geometry: { type: string; coordinates: unknown }; properties: { kind: string; rp: number; h: number; id?: string; top_h?: number; wall_h?: number; roof_h?: number; roof?: string } }[] } | null;
  if (!fc || m.getLayer('three:flood-wire')) return;
  const buildings: import('../three/flood-wire-layer').WireBuilding[] = [];
  for (const f of fc.features) {
    if (f.properties.kind !== 'building') continue;
    const polys = (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.type === 'MultiPolygon' ? f.geometry.coordinates : []) as [number, number][][][];
    for (const p of polys) if (p[0]?.length >= 4) buildings.push({ ring: p[0], h: f.properties.top_h ?? f.properties.h, rp: f.properties.rp, wall: f.properties.wall_h, roofH: f.properties.roof_h, roof: f.properties.roof, id: f.properties.id });
  }
  const { FloodWireLayer } = await import('../three/flood-wire-layer');
  if (!m.getStyle() || m.getLayer('three:flood-wire')) return;
  const layer = new FloodWireLayer(look.wireCentre ?? [m.getCenter().lng, m.getCenter().lat], buildings, look.byScenario ?? { '10': HIT_COLOR, '100': HIT_COLOR, '1000': HIT_COLOR });
  m.addLayer(layer, before);
  wireOf.set(m, layer);
}
