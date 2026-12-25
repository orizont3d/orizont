// The chosen building on the map: the same footprint extruded a hair taller in the accent over the city's own
// extrusion, and a ring at its foot; a thinner ring follows the pointer. Layers of their own over the buildings
// layer, filtered by the building's id; gone with the card.
import { defaultClicksOn } from '../core/map-clicks';
import type { Map as MLMap, MapMouseEvent, MapGeoJSONFeature } from 'maplibre-gl';
import { buildingIdAt } from '../core/step-chosen';

const SEL = 'fx:building-chosen', RING = 'fx:building-chosen-ring', HOVER = 'fx:building-hover';
// With fx.extrusion.shader on, the volumes are Three's and the module keeps an invisible footprint layer for the click.
export const BUILDING_LAYERS = ['od:cladiri-3d', 'od:cladiri-3d-pick', 'od:cladiri-3d-ghost'];

/** How the chosen building stands out: in the accent, or as a matte white mass lit cold, while the rest of a warm city
 *  stays warm. */
export interface ChosenLook { style: 'accent' | 'cold-white'; cold: string; fill?: number; edge?: number }
export const CHOSEN: ChosenLook = { style: 'accent', cold: '#e8f0ff', fill: 0.92, edge: 0 };

export function setChosen(m: MLMap, source: string, id: string | null, accent: string, look: ChosenLook = CHOSEN) {
  if (!m.getSource(source)) return;
  const cold = look.style === 'cold-white';
  const color = cold ? look.cold : accent;
  const at = (lid: string) => m.getLayer(lid);
  if (!at(SEL)) m.addLayer({ id: SEL, type: 'fill-extrusion', source, 'source-layer': 'buildings', filter: ['==', ['get', 'id'], ''],
    paint: { 'fill-extrusion-color': color, 'fill-extrusion-height': ['+', ['coalesce', ['get', 'h'], 9], 0.4], 'fill-extrusion-opacity': 0.92 } });
  if (!at(RING)) m.addLayer({ id: RING, type: 'line', source, 'source-layer': 'buildings', filter: ['==', ['get', 'id'], ''],
    paint: { 'line-color': color, 'line-width': 4, 'line-offset': -2 } });
  const f = ['==', ['get', 'id'], id ?? ''] as never;
  m.setFilter(SEL, f); m.setFilter(RING, f);
  m.setPaintProperty(SEL, 'fill-extrusion-color', color); m.setPaintProperty(RING, 'line-color', color);
  // The white mass: fully opaque and flat-lit (no vertical gradient), so it reads as one matte object.
  m.setPaintProperty(SEL, 'fill-extrusion-opacity', cold ? 1 : look.fill ?? 0.92);
  m.setPaintProperty(SEL, 'fill-extrusion-vertical-gradient', !cold);
}

export function clearChosen(m: MLMap) {
  for (const id of [SEL, RING, HOVER]) if (m.getLayer(id)) m.removeLayer(id);
}

/** Clicks and the pointer over the buildings: `onPick` gets the feature; the pointer cursor where a click picks one.
 *  The ring under the pointer is off unless `BUILDING_HOVER`. */
export const BUILDING_HOVER = false;
export function watchBuildings(m: MLMap, source: string, color: string, onPick: (f: MapGeoJSONFeature) => void): () => void {
  const layers = () => BUILDING_LAYERS.filter((l) => m.getLayer(l));
  // Not while a story keeps the map's clicks to itself (core/map-clicks.ts), whatever its React state says
  const click = (e: MapMouseEvent) => { if (!defaultClicksOn()) return; const f = m.queryRenderedFeatures(e.point, { layers: layers() })[0]; if (f) onPick(f); };
  const move = (e: MapMouseEvent) => {
    if (!m.getSource(source)) return;
    const f = m.queryRenderedFeatures(e.point, { layers: layers() })[0];
    m.getCanvas().style.cursor = f ? 'pointer' : '';
    if (!BUILDING_HOVER) return;
    if (!m.getLayer(HOVER)) m.addLayer({ id: HOVER, type: 'line', source, 'source-layer': 'buildings', filter: ['==', ['get', 'id'], ''], paint: { 'line-color': color, 'line-width': 1.5, 'line-opacity': 0.7 } });
    m.setFilter(HOVER, ['==', ['get', 'id'], String(f?.properties?.id ?? '')]);
    m.getCanvas().style.cursor = f ? 'pointer' : '';
  };
  m.on('click', click);
  m.on('mousemove', move);
  return () => { m.off('click', click); m.off('mousemove', move); m.getCanvas().style.cursor = ''; if (m.getLayer(HOVER)) m.removeLayer(HOVER); };
}

/** The buildings drawn in view, nearest the centre first (the keyboard's order). */
export function visibleBuildings(m: MLMap): MapGeoJSONFeature[] {
  const layers = BUILDING_LAYERS.filter((l) => m.getLayer(l));
  if (!layers.length) return [];
  const c = m.project(m.getCenter());
  const seen = new Set<string>();
  const out: { f: MapGeoJSONFeature; d: number }[] = [];
  for (const f of m.queryRenderedFeatures({ layers })) {
    const id = String(f.properties?.id ?? '');
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const g = f.geometry.type === 'Polygon' ? f.geometry.coordinates[0][0] : f.geometry.type === 'MultiPolygon' ? f.geometry.coordinates[0][0][0] : null;
    if (!g) continue;
    const p = m.project(g as [number, number]);
    out.push({ f, d: Math.hypot(p.x - c.x, p.y - c.y) });
  }
  return out.sort((a, b) => a.d - b.d).slice(0, 200).map((x) => x.f);
}

/** The building under lng/lat among the loaded tiles of `source` (a step's chosen point), or null if none is loaded. */
export function buildingAt(m: MLMap, source: string, at: [number, number]): string | null {
  if (!m.getSource(source)) return null;
  const fs = m.querySourceFeatures(source, { sourceLayer: 'buildings' })
    .map((f) => ({ id: String(f.properties?.id ?? f.id ?? ''), geometry: f.geometry }))
    .filter((f) => f.id);
  return buildingIdAt(fs, at[0], at[1]);
}
