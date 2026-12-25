// The map side of the global view (GLOBAL-VIEW F3, only with ?global=1): daily imagery (raster tiles from NASA GIBS), the
// night lights switch, satellites (filled dots, a ring would read as a quake) and wind (lines toward where it blows).
// Each source carries its own attribution, so the map's credit shows a layer only while it is drawn. Quakes stay with
// home-globe.ts (they are passed or not). Nothing here reads the network except the map pulling the GIBS tiles.
import type { Map as MLMap } from 'maplibre-gl';
import { putGeoJson } from './geojson-source';
import { dailyImageryTiles } from '../core/daily-imagery';
import { windSegments, type WindPoint } from '../core/wind';
import type { SatPos } from '../core/live-satellites';
import type { GlobeLayerId } from '../core/global-layers';
import { liveSource } from '../core/live-source';
import { lodAircraft, lodFires, lodShips, type Aircraft, type AirCell, type Fire, type Ship } from '../core/live-feeds';

const attr = (id: 'daily-imagery' | 'satellites' | 'wind' | 'aircraft' | 'fires' | 'air' | 'ships') => liveSource(id)!.credit.attribution;
export const GLOBAL_LAYER_IDS = ['fx:global-imagery', 'fx:global-wind', 'fx:global-sats', 'fx:global-sats-label', 'fx:global-air', 'fx:global-fires', 'fx:global-ships', 'fx:global-aircraft'];
export const GLOBAL_SOURCE_IDS = ['global/imagery', 'global/wind', 'global/sats', 'global/air', 'global/fires', 'global/ships', 'global/aircraft'];

/**
 * A white 32 x 32 RGBA shape for a map icon (added as an SDF image, so the layer colors it): a different SHAPE per layer,
 * not only a different color (aircraft: arrow, ships: diamond, air: square). Pure, no canvas.
 */
export function shapePixels(kind: 'arrow' | 'diamond' | 'square', size = 32): Uint8ClampedArray {
  const px = new Uint8ClampedArray(size * size * 4);
  const c = (size - 1) / 2;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const dx = (x - c) / c, dy = (y - c) / c; // -1..1, y down
    let inside = false;
    if (kind === 'diamond') inside = Math.abs(dx) + Math.abs(dy) <= 0.85;
    else if (kind === 'square') inside = Math.abs(dx) <= 0.7 && Math.abs(dy) <= 0.7;
    else inside = dy >= -0.9 && dy <= 0.8 && Math.abs(dx) <= (0.8 * (dy + 0.9)) / 1.7 && !(dy > 0.35 && Math.abs(dx) < (0.25 * (dy - 0.35)) / 0.45); // arrow with a notched tail
    if (inside) { const i = (y * size + x) * 4; px[i] = px[i + 1] = px[i + 2] = px[i + 3] = 255; }
  }
  return px;
}
const addShape = (m: MLMap, id: string, kind: 'arrow' | 'diamond' | 'square') => {
  if (!m.hasImage(id)) m.addImage(id, { width: 32, height: 32, data: shapePixels(kind) }, { sdf: true });
};

/** GeoJSON of the F4 objects (an arrow points along its track). Pure, so it is tested without a map. */
export const aircraftGeo = (a: Aircraft[]): GeoJSON.FeatureCollection => ({ type: 'FeatureCollection', features: a.map((p) => ({ type: 'Feature', properties: { track: p.track ?? 0 }, geometry: { type: 'Point', coordinates: [p.lng, p.lat] } })) });
export const shipsGeo = (a: Ship[]): GeoJSON.FeatureCollection => ({ type: 'FeatureCollection', features: a.map((p) => ({ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: [p.lng, p.lat] } })) });
export const firesGeo = (a: Fire[]): GeoJSON.FeatureCollection => ({ type: 'FeatureCollection', features: a.map((p) => ({ type: 'Feature', properties: { frp: p.frp ?? 0, conf: p.conf }, geometry: { type: 'Point', coordinates: [p.lng, p.lat] } })) });
export const airGeo = (a: AirCell[]): GeoJSON.FeatureCollection => ({ type: 'FeatureCollection', features: a.map((p) => ({ type: 'Feature', properties: { pm: p.pm25, n: p.n }, geometry: { type: 'Point', coordinates: [p.lng, p.lat] } })) });

export interface GlobalDraw { on: ReadonlySet<GlobeLayerId>; imageryDay: string; sats: SatPos[]; wind: WindPoint[]; aircraft: Aircraft[]; fires: Fire[]; air: AirCell[]; ships: Ship[]; reducedMotion: boolean }

const drop = (m: MLMap, layers: string[], source: string) => {
  for (const l of layers) if (m.getLayer(l)) m.removeLayer(l);
  if (m.getSource(source)) m.removeSource(source);
};

export function drawGlobal(m: MLMap, d: GlobalDraw) {
  if (!m.getStyle()) return;
  const firstSymbol = m.getStyle().layers.find((l) => l.type === 'symbol')?.id;
  const before = m.getLayer('fx:home-cities') ? 'fx:home-cities' : firstSymbol;
  // The night lights are the home globe's own layer: the switch only hides / shows it.
  if (m.getLayer('fx:home-lights')) m.setLayoutProperty('fx:home-lights', 'visibility', d.on.has('night-lights') ? 'visible' : 'none');

  // G10: the source's tiles change with the day, so the source is rebuilt when the day changes.
  const tiles = dailyImageryTiles(d.imageryDay);
  const cur = (m.getSource('global/imagery') as unknown as { tiles?: string[] } | undefined)?.tiles?.[0];
  if (!d.on.has('daily-imagery') || (cur && cur !== tiles)) drop(m, ['fx:global-imagery'], 'global/imagery');
  if (d.on.has('daily-imagery') && !m.getSource('global/imagery')) {
    m.addSource('global/imagery', { type: 'raster', tiles: [tiles], tileSize: 256, maxzoom: 9, attribution: attr('daily-imagery') });
    m.addLayer({ id: 'fx:global-imagery', type: 'raster', source: 'global/imagery', paint: { 'raster-opacity': 0.9 } }, m.getLayer('fx:home-lights') ? 'fx:home-lights' : firstSymbol);
  }

  // G7: wind as lines, the stronger the longer and the brighter.
  if (!d.on.has('wind') || !d.wind.length) drop(m, ['fx:global-wind'], 'global/wind');
  else {
    if (!m.getSource('global/wind')) m.addSource('global/wind', { type: 'geojson', data: windSegments(d.wind), attribution: attr('wind') });
    else putGeoJson(m, 'global/wind', windSegments(d.wind));
    if (!m.getLayer('fx:global-wind')) m.addLayer({ id: 'fx:global-wind', type: 'line', source: 'global/wind', layout: { 'line-cap': 'round' },
      paint: { 'line-color': ['interpolate', ['linear'], ['get', 'speed'], 0, '#7fd4ff', 10, '#d9f5ff', 20, '#ffffff'], 'line-width': 2.2, 'line-opacity': 0.9 } }, before);
  }

  // G3: filled dots; the ISS carries its name. No orbit lines (reduced motion: the positions move in rare steps).
  if (!d.on.has('satellites') || !d.sats.length) drop(m, ['fx:global-sats', 'fx:global-sats-label'], 'global/sats');
  else {
    const data = { type: 'FeatureCollection' as const, features: d.sats.map((s) => ({ type: 'Feature' as const, properties: { name: s.group === 'iss' ? 'ISS' : '', group: s.group },
      geometry: { type: 'Point' as const, coordinates: [s.lng, s.lat] } })) };
    if (!m.getSource('global/sats')) m.addSource('global/sats', { type: 'geojson', data, attribution: attr('satellites') });
    else putGeoJson(m, 'global/sats', data);
    if (!m.getLayer('fx:global-sats')) {
      m.addLayer({ id: 'fx:global-sats', type: 'circle', source: 'global/sats', paint: { 'circle-radius': ['match', ['get', 'group'], 'iss', 5, 3.5], 'circle-color': ['match', ['get', 'group'], 'iss', '#ffffff', 'earth-obs', '#ffd166', '#c8b6ff'], 'circle-stroke-color': '#02070c', 'circle-stroke-width': 1.2 } }, before);
      m.addLayer({ id: 'fx:global-sats-label', type: 'symbol', source: 'global/sats', filter: ['!=', ['get', 'name'], ''], layout: { 'text-field': ['get', 'name'], 'text-font': ['Noto Sans Regular'], 'text-size': 12, 'text-offset': [0, -1.2], 'text-allow-overlap': true }, paint: { 'text-color': '#ffffff', 'text-halo-color': '#02070c', 'text-halo-width': 1.5 } }, before);
    }
  }

  // F4. The zoom at the moment of drawing sets the LOD (fewer objects from afar). Current positions only, no trails.
  const z = m.getZoom();
  const put = (id: string, ids: string[], data: GeoJSON.FeatureCollection, a: 'aircraft' | 'fires' | 'air' | 'ships', add: () => void) => {
    if (!data.features.length) { drop(m, ids, id); return; }
    if (!m.getSource(id)) { m.addSource(id, { type: 'geojson', data, attribution: attr(a) }); add(); } else putGeoJson(m, id, data);
  };
  // G9 air: squares, a purple ramp (not the fires' orange), below the objects.
  if (!d.on.has('air')) drop(m, ['fx:global-air'], 'global/air');
  else put('global/air', ['fx:global-air'], airGeo(d.air), 'air', () => {
    addShape(m, 'fx-square', 'square');
    m.addLayer({ id: 'fx:global-air', type: 'symbol', source: 'global/air', layout: { 'icon-image': 'fx-square', 'icon-size': ['interpolate', ['linear'], ['zoom'], 0, 0.28, 6, 0.5], 'icon-allow-overlap': true },
      paint: { 'icon-color': ['interpolate', ['linear'], ['get', 'pm'], 0, '#e7defc', 15, '#a98af3', 35, '#7440d6', 75, '#3d1a8c', 150, '#1b0a52'], 'icon-opacity': 0.9, 'icon-halo-color': '#02070c', 'icon-halo-width': 1 } }, before);
  });
  // G6 fires: orange rings-less discs sized by power; a hotspot, not a confirmed fire.
  if (!d.on.has('fires')) drop(m, ['fx:global-fires'], 'global/fires');
  else put('global/fires', ['fx:global-fires'], firesGeo(lodFires(d.fires, z)), 'fires', () => {
    m.addLayer({ id: 'fx:global-fires', type: 'circle', source: 'global/fires', paint: { 'circle-radius': ['interpolate', ['linear'], ['get', 'frp'], 0, 2.5, 50, 5, 500, 9], 'circle-color': ['match', ['get', 'conf'], 'h', '#ff5a1f', '#ffa23a'], 'circle-opacity': 0.85, 'circle-stroke-color': '#02070c', 'circle-stroke-width': 0.8 } }, before);
  });
  // G5 ships: diamonds. G4 aircraft: arrows turned along their track, on top.
  if (!d.on.has('ships')) drop(m, ['fx:global-ships'], 'global/ships');
  else put('global/ships', ['fx:global-ships'], shipsGeo(lodShips(d.ships, z)), 'ships', () => {
    addShape(m, 'fx-diamond', 'diamond');
    m.addLayer({ id: 'fx:global-ships', type: 'symbol', source: 'global/ships', layout: { 'icon-image': 'fx-diamond', 'icon-size': ['interpolate', ['linear'], ['zoom'], 0, 0.3, 6, 0.5], 'icon-allow-overlap': true }, paint: { 'icon-color': '#7dffb0', 'icon-halo-color': '#02070c', 'icon-halo-width': 1 } }, before);
  });
  if (!d.on.has('aircraft')) drop(m, ['fx:global-aircraft'], 'global/aircraft');
  else put('global/aircraft', ['fx:global-aircraft'], aircraftGeo(lodAircraft(d.aircraft, z)), 'aircraft', () => {
    addShape(m, 'fx-arrow', 'arrow');
    m.addLayer({ id: 'fx:global-aircraft', type: 'symbol', source: 'global/aircraft', layout: { 'icon-image': 'fx-arrow', 'icon-size': ['interpolate', ['linear'], ['zoom'], 0, 0.3, 6, 0.5], 'icon-rotate': ['get', 'track'], 'icon-rotation-alignment': 'map', 'icon-allow-overlap': true }, paint: { 'icon-color': '#9be7ff', 'icon-halo-color': '#02070c', 'icon-halo-width': 1 } }, before);
  });
}

export function clearGlobal(m: MLMap) {
  if (!m.getStyle()) return;
  drop(m, ['fx:global-imagery'], 'global/imagery'); drop(m, ['fx:global-wind'], 'global/wind'); drop(m, ['fx:global-sats', 'fx:global-sats-label'], 'global/sats');
  drop(m, ['fx:global-air'], 'global/air'); drop(m, ['fx:global-fires'], 'global/fires'); drop(m, ['fx:global-ships'], 'global/ships'); drop(m, ['fx:global-aircraft'], 'global/aircraft');
  if (m.getLayer('fx:home-lights')) m.setLayoutProperty('fx:home-lights', 'visibility', 'visible');
}
