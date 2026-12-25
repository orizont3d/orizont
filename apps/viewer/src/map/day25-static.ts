// The story's marks source stayed "loading" from s2 on, so the city's outline, the night lines, the trajectory and
// the labels were in the data but never drawn; the world's lines, in a source of their own loaded once, drew. So
// everything that does not change inside a step lives in its own small, static sources (pipeline output in
// data/<place>/day25-*.geojson), each step only shows or hides them (`fx.day25`), with a short fade. Nothing here
// is rebuilt per step but the few labels.
import type { GeoJSONSource, Map as MLMap } from 'maplibre-gl';
import { dataUrl } from '@orizont3d/data/data';
import { styleUsable } from './day-layers';

export interface Day25Look {
  /** the UAT's outline and the Someșul Mic inside it */ city?: boolean;
  /** Natural Earth's coastlines and borders, the whole world (Romania a little clearer) */ world?: boolean;
  /** The world's coastlines too (the night step and the fly-out), Romania's border always */ coasts?: boolean;
  /** the back trajectory of the air that reached the city at 4 a.m. */ traj?: boolean;
  /** small place names, white, no box */ labels?: { label: string; at: [number, number] }[];
}
let look: Day25Look | null = null;
export const setDay25Look = (l: Day25Look | null) => { look = l; };

const FADE = { duration: 800, delay: 0 };
const L = { city: 'fx:d25-city', world: 'fx:d25-world', traj: 'fx:d25-traj', labels: 'fx:d25-labels' };

export function ensureDay25(m: MLMap, place: string) {
  if (!styleUsable(m)) { window.setTimeout(() => ensureDay25(m, place), 100); return; }
  try {
    const src = (id: string, file: string) => { if (!m.getSource(id)) m.addSource(id, { type: 'geojson', data: dataUrl(`data/${place}/${file}`) }); };
    src('d25-world', 'day25-world-lines.geojson'); src('d25-city', 'day25-city-lines.geojson'); src('d25-traj', 'day25-trajectory.geojson');
    if (!m.getSource('d25-labels')) m.addSource('d25-labels', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
    const before = m.getLayer('fx:distorted-pixels') ? 'fx:distorted-pixels' : undefined;
    const line = (id: string, source: string, paint: Record<string, unknown>) => {
      if (!m.getLayer(id)) m.addLayer({ id, type: 'line', source, layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { ...paint, 'line-opacity': 0, 'line-opacity-transition': FADE } as never }, before);
    };
    line(L.world, 'd25-world', { 'line-color': '#ffffff', 'line-width': 1 });
    // Of the world's lines only Romania's border
    m.setFilter(L.world, (look?.coasts ? ['any', ['==', ['get', 'ro'], true], ['==', ['get', 'line'], 'coast']] : ['==', ['get', 'ro'], true]) as never);
    line(L.city, 'd25-city', { 'line-color': '#ffffff', 'line-width': 1.2 });
    line(L.traj, 'd25-traj', { 'line-color': '#e8d27a', 'line-width': 1.2 });
    if (!m.getLayer(L.labels)) m.addLayer({ id: L.labels, type: 'symbol', source: 'd25-labels',
      layout: { 'text-field': ['get', 'label'], 'text-font': ['Noto Sans Regular'], 'text-size': 15, 'text-anchor': 'left', 'text-offset': [0.6, 0], 'text-allow-overlap': true, 'text-ignore-placement': true, 'text-letter-spacing': 0.04 },
      paint: { 'text-color': '#ffffff', 'text-halo-color': '#0b0e14', 'text-halo-width': 1, 'text-opacity': 0, 'text-opacity-transition': FADE } }, before);
    const l = look ?? {};
    m.setPaintProperty(L.world, 'line-opacity', l.world ? ['case', ['get', 'ro'], 0.75, 0.35] : 0);
    m.setPaintProperty(L.city, 'line-opacity', l.city ? 0.9 : 0);
    m.setPaintProperty(L.traj, 'line-opacity', l.traj ? 0.75 : 0);
    (m.getSource('d25-labels') as GeoJSONSource).setData({ type: 'FeatureCollection', features: (l.labels ?? []).map((x) => ({ type: 'Feature', properties: { label: x.label }, geometry: { type: 'Point', coordinates: x.at } })) });
    m.setPaintProperty(L.labels, 'text-opacity', l.labels?.length ? 0.75 : 0);
  } catch (e) { console.error('not added', e); }
}
