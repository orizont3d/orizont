// Finish F9: a line that lights the ground under it: under the transit lines, the flight tracks and
// the air routes, a wide, strongly blurred copy of the line in its own colour, faint, as if it cast light on the map.
// A copy of the layer's source, filter and colour, nothing new from the data. Loaded on demand (fx.groundGlow).
import type { LineLayerSpecification, Map as MLMap } from 'maplibre-gl';
import { fxOf } from '../core/fx';
import type { Theme } from '../core/types';
import { setFirefly } from './firefly';
import { sunAt } from './atmosphere';
import { SATELLITE_NIGHT_SOURCE, satelliteNightLayer, satelliteNightSource } from '../core/satellite-night';
import { latest } from './three-layers/road-effects';
import { clockSeconds } from './three-layers/clock-seconds';

/** The module line layers that glow (their ids on the map). */
export const GLOWING = ['od:transport', 'od:zboruri', 'od:rute-aeriene'];

/** The glow layer of a line layer: same source, source layer and filter, its colour, wide and blurred. */
export function glowOf(l: LineLayerSpecification, look: { width: number; opacity: number }): LineLayerSpecification {
  return {
    id: `${l.id}-ground`, type: 'line', source: l.source, ...(l['source-layer'] ? { 'source-layer': l['source-layer'] } : {}), ...(l.filter ? { filter: l.filter } : {}),
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: {
      'line-color': (l.paint?.['line-color'] ?? '#ffffff') as never,
      'line-width': ['interpolate', ['linear'], ['zoom'], 10, look.width * 0.35, 16, look.width] as never,
      'line-blur': ['interpolate', ['linear'], ['zoom'], 10, look.width * 0.3, 16, look.width * 0.9] as never,
      'line-opacity': look.opacity,
    },
  };
}

export function setGroundGlow(m: MLMap, theme: Theme) {
  const look = fxOf(theme).groundGlow;
  for (const id of GLOWING) {
    const l = m.getLayer(id) ? (m.getStyle().layers.find((x) => x.id === id) as LineLayerSpecification | undefined) : undefined;
    const gid = `${id}-ground`;
    if (!look.enabled || !l || l.type !== 'line') { if (m.getLayer(gid)) m.removeLayer(gid); continue; }
    if (m.getLayer(gid)) m.removeLayer(gid);
    m.addLayer(glowOf(l, look), id);
  }
  // The night lights from orbit (fx.satelliteNight): a raster over the basemap, under the modules' layers.
  const orbit = fxOf(theme).satelliteNight;
  if (m.getLayer(SATELLITE_NIGHT_SOURCE)) m.removeLayer(SATELLITE_NIGHT_SOURCE);
  if (orbit.enabled) {
    if (!m.getSource(SATELLITE_NIGHT_SOURCE)) m.addSource(SATELLITE_NIGHT_SOURCE, satelliteNightSource());
    m.addLayer(satelliteNightLayer(orbit) as never, m.getStyle().layers.find((l) => l.id.startsWith('od:') || l.type === 'symbol')?.id);
  }
  // The firefly look (fx.firefly) is the same idea taken further (halo, halo, core, on a veiled map): set with it.
  const now = latest(m);
  setFirefly(m, now.place, theme, clockSeconds(now.place, now.time), sunAt(now.place, now.time).altitude);
}
