// The energy frame (core/energy-clip.ts) on the map: the illustrative pulses running along the
// OpenStreetMap power lines (a GeoJSON source of small lights, moved every frame), lit roofs blinking with them when
// they run from the roofs, and the large or flat roofs appearing largest first. The module's own filter comes back
// when the frame ends. The lines are read from the module's tiles in view (querySourceFeatures), once per step.
import type { GeoJSONSource, Map as MLMap } from 'maplibre-gl';
import { energyNow, onEnergy, orient, pulsePoints, type EnergyFrame, type Line } from '../core/energy-clip';
import { heroCapGold } from './solar-panels';

const LINES = 'od:energie', ROOFS = 'od:energie-acoperisuri', SRC = 'fx:power-pulses', DOTS = 'fx:power-pulses', HALO = 'fx:power-pulses-halo';
const empty = { type: 'FeatureCollection' as const, features: [] };

/** The power lines' pieces in the module's tiles, as plain coordinate lists. */
function readLines(m: MLMap): Line[] {
  const layer = m.getLayer(LINES) as { source?: string; sourceLayer?: string } | undefined;
  if (!layer?.source) return [];
  const out: Line[] = [];
  for (const f of m.querySourceFeatures(layer.source, { sourceLayer: layer.sourceLayer ?? 'lines' })) {
    const g = f.geometry;
    if (g.type === 'LineString') out.push(g.coordinates as Line);
    else if (g.type === 'MultiLineString') for (const c of g.coordinates) out.push(c as Line);
  }
  return out;
}

/** Two #rrggbb colours mixed, `k` of the second. */
function mix(a: string, b: string, k: number): string {
  const p = (h: string, i: number) => parseInt(h.slice(1 + 2 * i, 3 + 2 * i), 16);
  return `#${[0, 1, 2].map((i) => Math.round(p(a, i) + (p(b, i) - p(a, i)) * k).toString(16).padStart(2, '0')).join('')}`;
}

export function wireEnergy(m: MLMap) {
  let own: unknown = undefined, ownColour: unknown = undefined, lines: Line[] | null = null, key = '';
  const ensure = () => {
    if (!m.getSource(SRC)) m.addSource(SRC, { type: 'geojson', data: empty });
    // A wide glow and a bright core
    if (!m.getLayer(HALO)) m.addLayer({ id: HALO, type: 'circle', source: SRC, paint: { 'circle-color': '#ffd166', 'circle-radius': ['interpolate', ['linear'], ['zoom'], 11, 10, 13, 16, 15, 26] as never, 'circle-blur': 1, 'circle-opacity': 0.7 } });
    if (!m.getLayer(DOTS)) m.addLayer({ id: DOTS, type: 'circle', source: SRC, paint: { 'circle-color': '#fffbe8', 'circle-radius': ['interpolate', ['linear'], ['zoom'], 11, 3, 13, 4.5, 15, 7] as never, 'circle-blur': 0.3, 'circle-opacity': 1 } });
  };
  const drop = () => { for (const id of [DOTS, HALO]) if (m.getLayer(id)) m.removeLayer(id); if (m.getSource(SRC)) m.removeSource(SRC); lines = null; key = ''; };
  let grew = false;
  const apply = (r: EnergyFrame | null) => {
    // 14:05: the hero terrace's trees grown early, off the main thread (map/solar-panels.ts pregrowTerrace)
    if (r && !grew) { grew = true; void import('./solar-panels').then((x) => x.pregrowTerrace()); }
    if (!m.getStyle()) return;
    if (r?.pulses && m.getLayer(LINES)) {
      ensure();
      const k = `${r.pulses.direction}|${r.pulses.from?.join(',') ?? ''}`;
      // the lines read again when the step (its direction) changes, or while none was in view yet
      if (k !== key || !lines?.length) { key = k; lines = orient(readLines(m), r.pulses.from, r.pulses.direction); }
      const pts = pulsePoints(lines, r.pulses.seconds);
      (m.getSource(SRC) as GeoJSONSource).setData({ type: 'FeatureCollection', features: pts.map((c) => ({ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: c } })) });
    } else if (m.getSource(SRC)) drop();
    heroCapGold(m, !!r?.roofHero);
    if (m.getLayer(ROOFS)) {
      if (own === undefined) own = m.getFilter(ROOFS) ?? null;
      if (ownColour === undefined) ownColour = m.getPaintProperty(ROOFS, 'fill-extrusion-color');
      const f = r?.roofFlash ?? 0;
      m.setPaintProperty(ROOFS, 'fill-extrusion-color', (f > 0.01 && typeof ownColour === 'string' ? mix(ownColour, '#fff3c4', f) : ownColour) as never);
      m.setPaintProperty(ROOFS, 'fill-extrusion-opacity', r?.roofOpacity ?? 1);
      const size = ['>=', ['coalesce', ['get', 'fp_ha'], 0], r?.roofsFrom != null && Number.isFinite(r.roofsFrom) ? r.roofsFrom : 1e9];
      // The hero roof lit first, whatever its size
      const which = r?.roofHero ? ['any', ['==', ['get', 'id'], r.roofHero], size] : size;
      m.setFilter(ROOFS, (r?.roofsFrom != null && r.roofsFrom > 0 ? ['all', own ?? true, which] : own) as never);
    } else { own = undefined; ownColour = undefined; }
  };
  onEnergy(apply);
  // A step's own look re-adds the
  // module's layers with their own filter (every roof); the current frame goes back on them at once, not a frame later
  // only when the layer itself is new (its own filter back): our setFilter / setPaintProperty fire styledata too, and
  // reading the filter then would take ours for the layer's own
  let seen: unknown = null;
  m.on('styledata', () => {
    const layer = m.getLayer(ROOFS) ?? null;
    if (layer === seen) return;
    seen = layer;
    if (layer && energyNow()) { own = undefined; ownColour = undefined; apply(energyNow()); }
  });
}
