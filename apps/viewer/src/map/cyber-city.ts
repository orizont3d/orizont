import { type Map as MLMap } from 'maplibre-gl';
import { type Place, type Theme } from '../core/types';
import { fxOf } from '../core/fx';
import { sunAt } from './atmosphere';
import { vectorSource } from './streets';

const ID = 'three:cyber-city';
const TRAFFIC_ID = 'three:traffic-sumo';
/** The streets as light (core/cyber-city.ts) while fx.cyberCity is on and the basemap has its vector roads. The
 *  layer reads the real Sun at the map's clock on every frame (`timeOf`); it is removed, its geometry and material
 *  disposed and its listeners off, when the look turns off. */
export const cyberCityOf = new WeakMap<MLMap, import('../three/cyber-city-layer').CyberCityLayer>();
const loading = new WeakSet<MLMap>();
export async function setCyberCity(m: MLMap, place: Place, theme: Theme, timeOf: () => string | undefined, before?: string) {
  const look = fxOf(theme).cyberCity;
  const has = cyberCityOf.get(m), source = look.enabled && m.getStyle() ? vectorSource(m) : undefined;
  if (!look.enabled || !source) { if (has && m.getLayer(ID)) m.removeLayer(ID); cyberCityOf.delete(m); return; }
  // An echo of the traffic scenario's bundles goes under that layer, not over it
  if (look.colorBy === 'load' && m.getLayer(TRAFFIC_ID)) before = TRAFFIC_ID;
  if (has) { has.setLook(look); if (!m.getLayer(ID)) m.addLayer(has, before); else if (before === TRAFFIC_ID) m.moveLayer(ID, before); has.setSource(source); return; }
  if (loading.has(m)) return;
  loading.add(m);
  try {
    const { CyberCityLayer } = await import('../three/cyber-city-layer');
    // the look may have turned off, or the style gone, while the chunk came
    if (cyberCityOf.get(m) || !m.getStyle() || !fxOf(theme).cyberCity.enabled) return;
    let at = '', sun = { altitude: -90, azimuth: 0 };
    const sunOf = () => { const t = timeOf() ?? ''; if (t !== at || !t) { at = t; sun = sunAt(place, t || undefined); } return sun; };
    const layer = new CyberCityLayer(source, place.center as [number, number], look, sunOf);
    m.addLayer(layer, before);
    cyberCityOf.set(m, layer);
  } finally { loading.delete(m); }
}

/** A
 *  second street layer over the first, from fx.cyberCityLine (the same look's keys; its own id, its own geometry).
 *  Off by default; removed and disposed like the first. */
const LINE_ID = 'three:cyber-city-line';
export const cyberCityLineOf = new WeakMap<MLMap, import('../three/cyber-city-layer').CyberCityLayer>();
const loadingLine = new WeakSet<MLMap>();
export async function setCyberCityLine(m: MLMap, place: Place, theme: Theme, timeOf: () => string | undefined, before?: string) {
  const look = (fxOf(theme) as unknown as { cyberCityLine: import('../core/cyber-city').CyberCityLook }).cyberCityLine;
  // A fed line layer reads its lines from that map layer's source (the flights), else the basemap's roads
  const fedSource = look?.feed ? (m.getLayer(look.feed) as { source?: string } | undefined)?.source : undefined;
  const has = cyberCityLineOf.get(m), source = look?.enabled && m.getStyle() ? (look.feed ? fedSource : vectorSource(m)) : undefined;
  if (!look?.enabled || !source) { if (has && m.getLayer(LINE_ID)) m.removeLayer(LINE_ID); cyberCityLineOf.delete(m); return; }
  if (has) { has.setLook(look); if (!m.getLayer(LINE_ID)) m.addLayer(has, before); has.setSource(source); return; }
  if (loadingLine.has(m)) return;
  loadingLine.add(m);
  try {
    const { CyberCityLayer } = await import('../three/cyber-city-layer');
    if (cyberCityLineOf.get(m) || !m.getStyle()) return;
    let at = '', sun = { altitude: -90, azimuth: 0 };
    const sunOf = () => { const t = timeOf() ?? ''; if (t !== at || !t) { at = t; sun = sunAt(place, t || undefined); } return sun; };
    const layer = new CyberCityLayer(source, place.center as [number, number], look, sunOf, LINE_ID);
    m.addLayer(layer, before);
    cyberCityLineOf.set(m, layer);
  } finally { loadingLine.delete(m); }
}
