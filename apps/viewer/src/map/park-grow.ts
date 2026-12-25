// The hero car park, every surface car park of the city and their square drawn on the map (core/park-grow.ts): the
// hero's footprint (data/cluj-napoca/utopia-hero.geojson) as asphalt fading out and a park filling it, the city's car
// parks (the utopia candidates of kind 'parking') turning green, the total as a square at true scale with its side
// from the manifest (utopia.parking_square_side_m), anchored east of the centre.
import type { GeoJSONSource, Map as MLMap } from 'maplibre-gl';
import type { Place } from '../core/types';
import { dataUrl } from '@orizont3d/data/data';
import { heroSrcOf, onParkGrow, squareAt } from '../core/park-grow';
import { addSource } from './style-layers';
import { setParkStreets } from './park-streets';

const MARK = 'fx:park-landmark', HERO = 'fx:park-hero', ASPHALT = 'fx:park-asphalt', GREEN = 'fx:park-hero-green', CITY = 'fx:park-city', CITYL = 'fx:park-city-glow', SQ = 'fx:park-square', SQL = 'fx:park-square-line', SQT = 'fx:park-square-label';
/** The
 *  park's ground (its asphalt, its green, the gravel alleys of map/park-trees.ts) kept together over every ground
 *  layer of the basemap (its parking aisles and markings among them), just under the first 3D or label layer, so the
 *  lawn covers what was there. Called when they appear, not every frame. */
export const PARK_ALLEYS = 'fx:park-alleys';
export function keepParkGround(m: MLMap) {
  if (!m.getStyle()) return;
  const mine = new Set([ASPHALT, GREEN, PARK_ALLEYS]);
  const top = m.getLayersOrder().find((id) => { const t = m.getLayer(id)?.type as string | undefined; return !mine.has(id) && (t === 'fill-extrusion' || t === 'custom' || t === 'symbol'); });
  for (const id of [ASPHALT, GREEN, PARK_ALLEYS]) if (m.getLayer(id)) m.moveLayer(id, top);
}
const grounded = new WeakMap<MLMap, boolean>();
/** The landmark label last given to each map's source (set again only when it changes). */
const markSet = new WeakMap<MLMap, string>();
// The city's car parks a
// brighter, saturated green with a glowing outline thick enough to read at z 12-13.
const C = { asphalt: '#6f6d68', park: '#6fae5c', city: '#7dff5c', square: '#2f7d32' };

export function wireParkGrow(m: MLMap, placeOf: () => Place | undefined) {
  let heroData = '';
  onParkGrow((r) => {
    const place = placeOf(); if (!m.getStyle() || !place?.sources.utopia) return;
    const ids = [ASPHALT, GREEN, CITY, CITYL, SQ, SQL, SQT, MARK];
    if (!r) { setParkStreets(m, null); grounded.set(m, false); for (const id of ids) if (m.getLayer(id)) m.setLayoutProperty(id, 'visibility', 'none'); return; }
    const heroSrc = heroSrcOf(r, place.id);
    // While the hero is a park, its aisles and service ways go (map/park-streets.ts).
    setParkStreets(m, heroSrc && r.dropStreets && r.hero >= 0.5 && r.asphalt < 0.5 ? heroSrc : null);
    const heroGeo = heroSrc ? dataUrl(heroSrc) : { type: 'FeatureCollection' as const, features: [] }, heroKey = heroSrc ?? '';
    if (!m.getSource(HERO)) { m.addSource(HERO, { type: 'geojson', data: heroGeo }); heroData = heroKey; }
    else if (heroData !== heroKey) { (m.getSource(HERO) as GeoJSONSource).setData(heroGeo); heroData = heroKey; }
    addSource(m, place, 'utopia');
    const util = `${place.id}/utopia`;
    if (!m.getLayer(CITY)) {
      grounded.set(m, false);
      m.addLayer({ id: CITY, type: 'fill', source: util, 'source-layer': 'candidates', filter: ['==', ['get', 'kind'], 'parking'], paint: { 'fill-color': C.city, 'fill-opacity': 0 } });
      m.addLayer({ id: CITYL, type: 'line', source: util, 'source-layer': 'candidates', filter: ['==', ['get', 'kind'], 'parking'], paint: { 'line-color': C.city, 'line-width': ['interpolate', ['linear'], ['zoom'], 11, 3, 13, 2.5, 16, 1.5] as never, 'line-blur': 1.5, 'line-opacity': 0 } });
      m.addLayer({ id: ASPHALT, type: 'fill', source: HERO, paint: { 'fill-color': C.asphalt, 'fill-opacity': 0 } });
      m.addLayer({ id: GREEN, type: 'fill', source: HERO, paint: { 'fill-color': C.park, 'fill-opacity': 0 } });
      const side = r.side, lng = 23.66, lat = 46.745;
      // A style change now carries the
      // app's own sources (map/MapView.tsx carryOwn) while it drops the layers; set the data on a source still there.
      const sqData = { type: 'FeatureCollection' as const, features: side ? [{ type: 'Feature' as const, properties: {}, geometry: { type: 'Polygon' as const, coordinates: [squareAt(lng, lat, side)] } }] : [] };
      if (m.getSource(SQ)) (m.getSource(SQ) as GeoJSONSource).setData(sqData); else m.addSource(SQ, { type: 'geojson', data: sqData });
      const sqtData = { type: 'FeatureCollection' as const, features: side ? [{ type: 'Feature' as const, properties: {}, geometry: { type: 'Point' as const, coordinates: [lng, lat] } }] : [] };
      if (m.getSource(SQT)) (m.getSource(SQT) as GeoJSONSource).setData(sqtData); else m.addSource(SQT, { type: 'geojson', data: sqtData });
      m.addLayer({ id: SQ, type: 'fill', source: SQ, paint: { 'fill-color': C.square, 'fill-opacity': 0 } });
      m.addLayer({ id: SQL, type: 'line', source: SQ, paint: { 'line-color': C.square, 'line-width': 2, 'line-opacity': 0 } });
      m.addLayer({ id: SQT, type: 'symbol', source: SQT, layout: { 'text-field': '', 'text-size': 14, 'text-font': ['Noto Sans Regular'], 'text-allow-overlap': true }, paint: { 'text-color': '#1b3d1d', 'text-halo-color': '#ffffff', 'text-halo-width': 1.6, 'text-opacity': 0 } });
    }
    if (!m.getLayer(MARK)) { markSet.delete(m); if (!m.getSource(MARK)) m.addSource(MARK, { type: 'geojson', data: { type: 'FeatureCollection', features: [] } }); m.addLayer({ id: MARK, type: 'symbol', source: MARK, layout: { 'text-field': ['get', 't'], 'text-size': 13, 'text-font': ['Noto Sans Regular'], 'text-allow-overlap': true }, paint: { 'text-color': '#3a3a3a', 'text-halo-color': '#ffffff', 'text-halo-width': 1.4, 'text-opacity': 0.85 } }); }
    // The label's data set only when it changes; setData on every frame re-tiled the source and,
    // over the terrain, redrew every draped layer each frame (~1.3 s a frame in the measure). The paint and layout
    // setters already skip an equal value (MapLibre's own check).
    const key = r.landmark ? `${r.landmark.text}|${r.landmark.at.join(',')}` : '';
    if (markSet.get(m) !== key) { markSet.set(m, key); (m.getSource(MARK) as import('maplibre-gl').GeoJSONSource).setData({ type: 'FeatureCollection', features: r.landmark ? [{ type: 'Feature', properties: { t: r.landmark.text }, geometry: { type: 'Point', coordinates: r.landmark.at } }] : [] }); }
    for (const id of ids) m.setLayoutProperty(id, 'visibility', 'visible');
    if (!grounded.get(m)) { grounded.set(m, true); keepParkGround(m); }
    m.setPaintProperty(ASPHALT, 'fill-color', r.accent || C.asphalt);
    m.setPaintProperty(ASPHALT, 'fill-opacity', 0.85 * r.asphalt);
    // An opaque lawn (0.9 let the basemap's parking pattern through)
    m.setPaintProperty(GREEN, 'fill-opacity', r.hero);
    // The step's own green for the car parks (Manhattan on civic), else the bright one.
    m.setPaintProperty(CITY, 'fill-color', r.cityColor || C.city);
    m.setPaintProperty(CITYL, 'line-color', r.cityColor || C.city);
    m.setPaintProperty(CITY, 'fill-opacity', 0.9 * r.city);
    m.setPaintProperty(CITYL, 'line-opacity', r.city);
    m.setPaintProperty(SQ, 'fill-opacity', 0.45 * r.square);
    m.setPaintProperty(SQL, 'line-opacity', r.square);
    m.setPaintProperty(SQT, 'text-opacity', r.square);
    m.setLayoutProperty(SQT, 'text-field', r.label);
  });
}
