// The firefly look on the map (fx.firefly, core/firefly.ts): the chosen line layers and the place's mapped street
// lamps drawn as light (outer halo, inner halo, white core) over a veil that takes the basemap nearly to black.
// Copies of what is already on the map (the line's source, filter and color; the lamps file as it is): nothing new
// from the data. Loaded on demand, with the ground glow.
import type { BackgroundLayerSpecification, CircleLayerSpecification, LineLayerSpecification, Map as MLMap } from 'maplibre-gl';
import { dataUrl } from '@orizont3d/data/data';
import { byZoom, fireflyFilter, fireflyIds, fireflyNightShare, fireflyPasses, twinkleFactors, twinkleOpacity, type FireflyLook } from '../core/firefly';
import { fxOf } from '../core/fx';
import { prefersReducedMotion } from '../core/motion';
import type { Place, Theme } from '../core/types';
import { fxOff } from './fx-off';

export const VEIL = 'fx:firefly-veil';
export const LAMPS = 'fx:firefly-lamps';
const PARTS = ['outer', 'inner', 'core'] as const;

/** The veil: a background layer, so everything under it (the basemap) dims and everything above it keeps its light. */
export function fireflyVeil(look: Pick<FireflyLook, 'veil' | 'veilColor'>): BackgroundLayerSpecification {
  return { id: VEIL, type: 'background', paint: { 'background-color': look.veilColor, 'background-opacity': Math.min(0.95, Math.max(0, look.veil)) } };
}

/** A line layer's three light passes, widest first: same source, source layer and filter; the halos in the look's
 *  color or the line's own, the core in the core color. */
export function fireflyLines(l: LineLayerSpecification, look: FireflyLook): LineLayerSpecification[] {
  const filter = fireflyFilter(l.filter, look.only) as LineLayerSpecification['filter'];
  return fireflyPasses(look).map((p) => ({
    id: `${l.id}-firefly-${p.part}`, type: 'line', source: l.source, ...(l['source-layer'] ? { 'source-layer': l['source-layer'] } : {}), ...(filter ? { filter } : {}),
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: {
      // The lines may have their own colour (fx.firefly.lineColor), apart from the lamps' (look.color)
      'line-color': (p.core ? look.core : look.lineColor || look.color || l.paint?.['line-color'] || '#ffffff') as never,
      'line-width': byZoom(p.size * (p.core ? 0.5 : 2)) as never,
      'line-blur': byZoom(p.size * (p.core ? 0.5 : 2) * p.blur) as never,
      'line-opacity': p.opacity,
    },
  }));
}

/** The points' three passes on `source` (a GeoJSON source with generated ids, so the groups can breathe apart). */
export function fireflyPoints(source: string, look: FireflyLook, color: string, factors: number[] = [1]): CircleLayerSpecification[] {
  return fireflyPasses(look).map((p) => ({
    id: `${LAMPS}-${p.part}`, type: 'circle', source,
    paint: {
      'circle-color': p.core ? look.core : look.color || color,
      'circle-radius': byZoom(p.size) as never,
      'circle-blur': p.blur,
      'circle-opacity': twinkleOpacity(p.opacity, factors) as never,
      'circle-pitch-alignment': 'map',
    },
  }));
}

const drop = (m: MLMap, id: string) => { if (m.getLayer(id)) m.removeLayer(id); };

/** Everything the look put on the map, taken away (the lamps' source stays: it is the place's file). */
function clear(m: MLMap) {
  for (const l of m.getStyle().layers) if (l.id === VEIL || l.id.startsWith(`${LAMPS}-`) || /-firefly-(outer|inner|core)$/.test(l.id)) drop(m, l.id);
}

/** The id of the layer drawn right after `id` (to add something over it), or undefined when it is the last. */
const after = (m: MLMap, id: string) => { const ls = m.getStyle().layers; const i = ls.findIndex((x) => x.id === id); return i >= 0 ? ls[i + 1]?.id : undefined; };

/** The look with its lights at `share` of their brightness (the dawn: fx.firefly.bySun), the veil lifted alike. */
const dimmed = (look: FireflyLook, share: number): FireflyLook => (share >= 1 ? look : { ...look, intensity: look.intensity * share, veil: look.veil * share });

export function setFirefly(m: MLMap, place: Place, theme: Theme, seconds = 0, sunAltitude = -90) {
  const set = fxOf(theme).firefly;
  clear(m);
  if (!set.enabled || fxOff('firefly')) return;
  const look = dimmed(set, fireflyNightShare(sunAltitude, set));
  // The veil under the first module layer: the basemap goes dark, the modules and the lights stay.
  if (set.veil > 0) m.addLayer(fireflyVeil(look), m.getStyle().layers.find((l) => l.id.startsWith('od:'))?.id);
  for (const id of fireflyIds(look.layers)) {
    const l = m.getLayer(id) ? (m.getStyle().layers.find((x) => x.id === id) as LineLayerSpecification | undefined) : undefined;
    if (!l || l.type !== 'line') continue;
    const [outer, inner, core] = fireflyLines(l, look);
    m.addLayer(outer, id); m.addLayer(inner, id); m.addLayer(core, after(m, id));
  }
  const lamps = place.sources.lamps;
  if (look.lamps && lamps) {
    if (!m.getSource(LAMPS)) m.addSource(LAMPS, { type: 'geojson', data: dataUrl(lamps.url), generateId: true });
    for (const c of fireflyPoints(LAMPS, look, theme.palette.accent, twinkleFactors(seconds, look, prefersReducedMotion()))) m.addLayer(c);
  }
}

/** The look on the clock at `seconds`, the Sun `sunAltitude` degrees over the horizon: the points' breathing and, with
 *  `bySun`, every light and the veil at the night's share (only opacities change; nothing while the look is still). */
export function tickFirefly(m: MLMap, theme: Theme, seconds: number, sunAltitude = -90) {
  const set = fxOf(theme).firefly;
  if (!set.enabled || (!set.twinkle && !set.bySun)) return;
  const look = dimmed(set, fireflyNightShare(sunAltitude, set));
  const passes = fireflyPasses(look);
  const put = (id: string, prop: string, v: unknown) => { if (m.getLayer(id) && JSON.stringify(m.getPaintProperty(id, prop as never)) !== JSON.stringify(v)) m.setPaintProperty(id, prop as never, v as never); };
  if (m.getLayer(`${LAMPS}-outer`)) {
    const factors = twinkleFactors(seconds, look, prefersReducedMotion());
    passes.forEach((p, i) => put(`${LAMPS}-${PARTS[i]}`, 'circle-opacity', twinkleOpacity(p.opacity, factors)));
  }
  if (!set.bySun) return;
  for (const id of fireflyIds(look.layers)) passes.forEach((p, i) => put(`${id}-firefly-${PARTS[i]}`, 'line-opacity', p.opacity));
  put(VEIL, 'background-opacity', fireflyVeil(look).paint!['background-opacity']);
}
