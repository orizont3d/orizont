// The valley on the map. While the contours draw, only they and the neighbourhood
// names are on the map: every other layer (the basemap's streets, water, labels and POIs, the modules' lines and stops,
// the route ribbon, the effects) faded to nothing, back after; the 3D terrain and its hillshade rise from flat with
// the drawing. The factors come from the clip's clock (core/contour-rise.ts valleyAt); they are applied every frame
// by the contour layer and again to any layer added while they hold (a step's look rebuilt), so no layer shows a
// frame at full opacity.
import type { AllPaintProperties, Map as MLMap } from 'maplibre-gl';
import { fxOff } from './fx-off';
import { riseNow, valleyAt, type ValleyLook } from '../core/contour-rise';
import { scaleOpacity } from '../core/opacity-scale';
import { fullTerrain } from '../core/terrain-scale';

/** What stays: the ground's colour, the contours, the neighbourhood names (and the hillshade, scaled with the terrain). */
const KEEP = (id: string, type: string) => type === 'background' || type === 'hillshade' || id.startsWith('fx:contour') || id === 'fx:suburb';
const OPACITY: Record<string, (keyof AllPaintProperties)[]> = {
  line: ['line-opacity'], circle: ['circle-opacity', 'circle-stroke-opacity'], symbol: ['text-opacity', 'icon-opacity'], fill: ['fill-opacity'],
  'fill-extrusion': ['fill-extrusion-opacity'], raster: ['raster-opacity'], heatmap: ['heatmap-opacity'], 'color-relief': ['color-relief-opacity'] as never,
};
interface State { others: number; terrain: number; kept: Map<string, unknown>; wrote: Map<string, string>; hidden: Set<string>; faded: boolean }
const states = new WeakMap<MLMap, State>();
/** The hillshades' own exaggeration (map/terrain-look.ts writes it), scaled here with the terrain. */
const shades = new WeakMap<MLMap, Map<string, unknown>>();

/** An expression that reads the features (a change of it reloads the source). */
export const readsFeatures = (v: unknown) => Array.isArray(v) && /\["(get|has|feature-state|geometry-type|id|properties|in)"/.test(JSON.stringify(v));

/** The valley's factors now, from the clip's clock and the step's contour look; null when no valley is driven. */
export function valleyNow(look: (ValleyLook & { enabled?: boolean }) | undefined) {
  const u = riseNow();
  if (!look?.enabled || !(look.rise > 0) || u === null) return null;
  const v = valleyAt(u, look);
  return { others: v.others, terrain: look.grow ? v.terrain : 1 };
}

/** Apply the factors: every layer but the kept ones at `others`, the terrain and the hillshades at `terrain`. */
export function applyValley(m: MLMap, others: number, terrain: number) {
  if (!m.getStyle()) return;
  let st = states.get(m);
  if (!st) {
    if (others >= 1 && terrain >= 1) return;
    st = { others: 1, terrain: 1, kept: new Map(), wrote: new Map(), hidden: new Set(), faded: false };
    states.set(m, st);
  }
  st.others = others; st.terrain = terrain;
  // The layers are touched only while the fade
  // holds, their own values read when it starts (the clip's quiet map and the ribbon's dim may have set them), put back
  // once it ends; at 1 nothing is written, so no other look is undone.
  if (others >= 1 && !st.faded) { shadeTerrain(m, terrain); setTerrainK(m, terrain); if (terrain >= 1) states.delete(m); return; }
  if (others < 1 && !st.faded) { st.kept.clear(); st.wrote.clear(); st.faded = true; }
  for (const id of m.getLayersOrder()) {
    const l = { id, type: m.getLayer(id)?.type as string };
    if (!l.type || KEEP(l.id, l.type)) continue;
    const off = l.type === 'custom' ? others < 0.5 : others <= 0.01;
    if (off !== st.hidden.has(l.id) && (!off || m.getLayoutProperty(l.id, 'visibility') !== 'none')) {
      m.setLayoutProperty(l.id, 'visibility', off ? 'none' : 'visible');
      if (off) st.hidden.add(l.id); else st.hidden.delete(l.id);
    }
    if (l.type === 'custom') continue;
    for (const p of OPACITY[l.type] ?? []) {
      const key = `${l.id}|${p}`;
      // A value someone else wrote since our last one (the hour's street lights, a rebuilt
      // layer) is the layer's own from now on, so it is scaled too and comes back at the end.
      const now = m.getPaintProperty(l.id, p);
      if (!st.kept.has(key) || (st.wrote.has(key) && st.wrote.get(key) !== JSON.stringify(now ?? null))) st.kept.set(key, now);
      // An opacity that reads the features (a road's class) makes
      // MapLibre reload its whole source when it changes, so it moves in tenths (ten reloads a fade, not one a frame).
      const own = st.kept.get(key), value = others >= 1 ? own : scaleOpacity(own, readsFeatures(own) ? Math.round(others * 10) / 10 : others);
      try { m.setPaintProperty(l.id, p, value as never); st.wrote.set(key, JSON.stringify(m.getPaintProperty(l.id, p) ?? null)); } catch { /* a property this layer does not take */ }
    }
  }
  if (others >= 1) { st.faded = false; st.kept.clear(); st.wrote.clear(); st.hidden.clear(); }
  shadeTerrain(m, terrain);
  setTerrainK(m, terrain);
  if (others >= 1 && terrain >= 1) states.delete(m);
}
function setTerrainK(m: MLMap, terrain: number) {
  const t = fullTerrain(m);
  if (!t) return;
  const now = m.getTerrain(), want = t.exaggeration * terrain;
  if (terrain <= 0 || fxOff('terrain')) { if (now) m.setTerrain(null); }
  else if (!now || Math.abs((now.exaggeration ?? 0) - want) > 1e-4) m.setTerrain({ source: t.source, exaggeration: want });
}
/** Put the last factors on layers just added (a rebuilt look), before they are drawn. */
export function reapplyValley(m: MLMap) {
  const st = states.get(m);
  if (st) applyValley(m, st.others, st.terrain);
}
/** The terrain's factor the style should start from (1 = none driven). */
export const valleyTerrain = (m: MLMap) => states.get(m)?.terrain ?? 1;

/** A hillshade's own exaggeration, recorded, then set times the valley's terrain factor. */
export function setShade(m: MLMap, id: string, value: unknown) {
  const own = shades.get(m) ?? new Map<string, unknown>();
  shades.set(m, own);
  own.set(id, value);
  m.setPaintProperty(id, 'hillshade-exaggeration', scaleOpacity(value, valleyTerrain(m)) as never);
}
function shadeTerrain(m: MLMap, k: number) {
  for (const l of m.getStyle().layers) {
    if (l.type !== 'hillshade') continue;
    const own = shades.get(m)?.get(l.id) ?? m.getPaintProperty(l.id, 'hillshade-exaggeration') ?? 0.5;
    if (!shades.get(m)?.has(l.id)) { const s = shades.get(m) ?? new Map<string, unknown>(); s.set(l.id, own); shades.set(m, s); }
    m.setPaintProperty(l.id, 'hillshade-exaggeration', scaleOpacity(own, k) as never);
  }
}
