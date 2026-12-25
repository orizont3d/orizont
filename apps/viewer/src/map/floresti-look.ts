// The main road and the Dorling cartogram on the map (core/floresti-look.ts). The road: one line with lineMetrics, its
// gradient opaque up to the drawn share; the cartogram: the units' outlines, then the circles (area by the 2021
// residents) growing from their units to their place, Florești in the accent, the others light, then still with one
// label each (name · residents).
import type { GeoJSONSource, Map as MLMap } from 'maplibre-gl';
import type { Place } from '../core/types';
import { dataUrl } from '@orizont3d/data/data';
import { onFloresti, type FlorestiDraw } from '../core/floresti-look';
import { circlesAt, type DorlingProps } from '../core/dorling-morph';
import { BUBBLE_LABEL_SIZE, bubbleLabelPlaces } from '../core/dorling-labels';
import { safeInsets } from '../core/series-cards';

const MARK = 'fx:main-road-landmark', ROAD = 'fx:main-road', ROAD_GLOW = 'fx:main-road-glow', ROAD_CASE = 'fx:main-road-case', DOR = 'fx:dorling', DOR_LINE = 'fx:dorling-line', DOR_LABEL = 'fx:dorling-label', DOR_PTS = 'fx:dorling-points', DOR_UNITS = 'fx:dorling-units',
  STRIP = 'fx:main-road-strip', STRIP_LINE = 'fx:main-road-strip-line', PL = 'fx:main-road-places', PL_OFF = 'fx:main-road-places-off', PL_ON = 'fx:main-road-places-on';

const CASE = '#3b2a12';
// The places on the strip dark green with a white ring (4.9:1 on the
// warm terrain, the ring 4.1:1 on the step's darker blocks), the others slate, smaller (4.6:1).
export const PLACE_ON = '#0b6e4f', PLACE_OFF = '#5f6670';

/** The places on the strip are the first `k`s: the share times the most the file can hold there is enough to count them
 *  (a k past the last place on the strip is one off it, which the filter's `on` leaves out). */
const ON_MAX = 1000;

function gradient(color: string, share: number) {
  const s = Math.min(0.999, Math.max(0.001, share));
  return ['interpolate', ['linear'], ['line-progress'], 0, color, s, color, Math.min(1, s + 0.0005), 'rgba(0,0,0,0)', 1, 'rgba(0,0,0,0)'];
}

type DorFeat = { type: 'Feature'; properties: DorlingProps; geometry: { type: 'Polygon'; coordinates: [number, number][][] } };
type Fc = { type: 'FeatureCollection'; features: unknown[] };
const fc = (features: unknown[]): Fc => ({ type: 'FeatureCollection', features });

export function wireFloresti(m: MLMap, placeOf: () => Place | undefined) {
  // V2: the cartogram's circles and the units' outlines fetched once per place, the circles rebuilt per frame
  // while they morph (8 polygons x 72 vertices). Outlines missing (dorling-units.geojson not built): none drawn.
  let geo: { place: string; circles: DorFeat[]; units: Fc | null } | null = null, loading = '', drawnK = -1;
  function load(place: string) {
    if (loading === place) return; loading = place;
    const get = (f: string) => fetch(dataUrl(`data/${place}/${f}`)).then((x) => (x.ok ? x.json() : null)).catch(() => null);
    void Promise.all([get('dorling.geojson'), get('dorling-units.geojson')]).then(([c, u]) => {
      if (!c) return;
      geo = { place, circles: (c as { features: DorFeat[] }).features, units: u as Fc | null }; drawnK = -1;
      apply(last);
    });
  }
  let placedKey = '';
  function placeDorlingLabels(locale: string) {
    try {
      if (!geo || Math.abs(m.getBearing()) > 0.5 || m.getPitch() > 0.5) return;
      const box = m.getContainer(), w = box.clientWidth, h = box.clientHeight, c = m.getCenter(), zoom = m.getZoom();
      if (!(w > 0 && h > 0)) return;
      const key = `${geo.place}|${locale}|${w}x${h}|${zoom.toFixed(2)}|${c.lng.toFixed(4)},${c.lat.toFixed(4)}`;
      if (key === placedKey) return;
      const format = w / h >= 1.5 ? '16x9' : w / h <= 0.65 ? '9x16' : w / h < 0.9 ? '4x5' : '1x1';
      const nf = new Intl.NumberFormat(locale);
      const feats = geo.circles.filter((f) => f.properties.centre).map((f) => ({ id: String(f.properties.siruta), name: String(f.properties.name), pop: Number(f.properties.pop), r_m: Number(f.properties.r_m), centre: f.properties.centre as [number, number] }));
      const { at } = bubbleLabelPlaces(feats, { lng: c.lng, lat: c.lat, zoom, w, h }, (f) => `${f.name} \u00b7 ${nf.format(f.pop)}`, safeInsets(format));
      (m.getSource(DOR_PTS) as GeoJSONSource).setData(fc(geo.circles.filter((f) => f.properties.centre).map((f) => ({ type: 'Feature', properties: f.properties, geometry: { type: 'Point', coordinates: at.get(String(f.properties.siruta)) ?? f.properties.centre } }))) as never);
      placedKey = key;
    } catch { /* the labels stay at their circles' centres */ }
  }
  function drawDorling(place: string, d: NonNullable<FlorestiDraw['dorling']>) {
    if (geo?.place !== place) { load(place); return; }
    if (!m.getSource(DOR)) {
      drawnK = -1;
      m.addSource(DOR, { type: 'geojson', data: fc([]) as never });
      m.addSource(DOR_UNITS, { type: 'geojson', data: fc([]) as never });
      // The labels on one point per circle (its centre), not on the polygons, which
      // MapLibre labels once per tile (Cluj-Napoca three times on the frame).
      m.addSource(DOR_PTS, { type: 'geojson', data: fc([]) as never });
    }
    if (!m.getLayer(DOR)) {
      m.addLayer({ id: DOR_UNITS, type: 'line', source: DOR_UNITS, layout: { 'line-join': 'round' }, paint: { 'line-color': '#2f2a22', 'line-width': 1.6, 'line-opacity': 0 } });
      m.addLayer({ id: DOR, type: 'fill', source: DOR, paint: { 'fill-color': '#aab1bb', 'fill-opacity': 0 } });
      m.addLayer({ id: DOR_LINE, type: 'line', source: DOR, paint: { 'line-color': '#2f2a22', 'line-width': 1.5, 'line-opacity': 0 } });
      // V2: one line "Florești · 52.735", never hidden by a collision (the labels stay to the end),
      // the most populous drawn last (on top).
      m.addLayer({ id: DOR_LABEL, type: 'symbol', source: DOR_PTS, layout: { 'text-field': '', 'text-size': BUBBLE_LABEL_SIZE as never, 'text-font': ['Noto Sans Regular'], 'text-allow-overlap': true, 'text-ignore-placement': true, 'symbol-sort-key': ['get', 'pop'], 'symbol-placement': 'point' }, paint: { 'text-color': '#1b1b1f', 'text-halo-color': '#ffffff', 'text-halo-width': 1.4, 'text-opacity': 0 } });
    }
    if (drawnK < 0) {
      placedKey = '';
      (m.getSource(DOR_UNITS) as GeoJSONSource).setData((geo.units ?? fc([])) as never);
      (m.getSource(DOR_PTS) as GeoJSONSource).setData(fc(geo.circles.filter((f) => f.properties.centre).map((f) => ({ type: 'Feature', properties: f.properties, geometry: { type: 'Point', coordinates: f.properties.centre } }))) as never);
    }
    if (d.k !== drawnK) { (m.getSource(DOR) as GeoJSONSource).setData(fc(circlesAt(geo.circles, d.k)) as never); drawnK = d.k; }
    const hi = d.highlight, isHi = ['==', ['get', 'siruta'], hi] as never;
    m.setPaintProperty(DOR, 'fill-color', ['case', isHi, '#ff6a00', '#aab1bb']);
    m.setPaintProperty(DOR, 'fill-opacity', 0.9 * d.circles);
    m.setPaintProperty(DOR_LINE, 'line-opacity', 0.8 * d.circles);
    m.setPaintProperty(DOR_UNITS, 'line-color', ['case', isHi, '#ff6a00', '#2f2a22']);
    m.setPaintProperty(DOR_UNITS, 'line-opacity', 0.9 * d.outline);
    m.setLayoutProperty(DOR_LABEL, 'text-field', ['concat', ['get', 'name'], ' \u00b7 ', ['number-format', ['get', 'pop'], { locale: d.locale }]]);
    m.setPaintProperty(DOR_LABEL, 'text-opacity', d.labels ? d.label : 0);
    // Once the circles are still, each label takes its place (core/dorling-labels.ts): at its circle's
    // centre when it fits there, else beside the circle, on no other label and no other circle, inside the frame's safe area.
    // Only on a flat, north-up view (the cartogram's own); anything unexpected leaves the labels at their centres, as before.
    if (d.labels && d.label > 0 && d.k >= 1) placeDorlingLabels(d.locale);
    for (const id of [DOR_UNITS, DOR, DOR_LINE, DOR_LABEL]) m.setLayoutProperty(id, 'visibility', 'visible');
  }
  // A frame that comes before the style is there is applied once the map is idle, never dropped.
  let pending = false, last: Parameters<Parameters<typeof onFloresti>[0] & object>[0] = null;
  onFloresti((r) => { last = r; apply(r); });
  function apply(r: typeof last) {
    const place = placeOf(); if (!place) return;
    if (!m.getStyle()) { if (!pending) { pending = true; m.once('idle', () => { pending = false; apply(last); }); } return; }
    const all = [ROAD_GLOW, ROAD_CASE, ROAD, MARK, DOR, DOR_LINE, DOR_LABEL, STRIP, STRIP_LINE, PL_OFF, PL_ON];
    for (const id of all) if (m.getLayer(id)) m.setLayoutProperty(id, 'visibility', 'none');
    if (m.getLayer(DOR_UNITS)) m.setLayoutProperty(DOR_UNITS, 'visibility', 'none');
    if (!r) return;
    if (r.road) {
      if (!m.getSource(ROAD)) m.addSource(ROAD, { type: 'geojson', data: dataUrl(`data/${place.id}/main-road.geojson`), lineMetrics: true });
      if (!m.getLayer(ROAD)) {
        m.addLayer({ id: ROAD_GLOW, type: 'line', source: ROAD, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-width': 14, 'line-blur': 8, 'line-opacity': 0.45, 'line-gradient': gradient(r.road.color, 0) as never } });
        // A dark casing under the yellow line, 1.44:1 alone on the warm terrain, so its
        // edge holds 3:1 on any ground (the satellite too).
        m.addLayer({ id: ROAD_CASE, type: 'line', source: ROAD, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-width': r.road.width + 3, 'line-opacity': 0.85, 'line-gradient': gradient(CASE, 0) as never } });
        m.addLayer({ id: ROAD, type: 'line', source: ROAD, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-width': r.road.width, 'line-gradient': gradient(r.road.color, 0) as never } });
      }
      const pl = r.road.places;
      if (pl) {
        if (!m.getSource(STRIP)) m.addSource(STRIP, { type: 'geojson', data: dataUrl(`data/${place.id}/main-road-strip.geojson`) });
        if (!m.getLayer(STRIP)) {
          // Under the road (its casing first): a discreet fill in the road's colour and a dashed edge.
          const below = m.getLayer(ROAD_GLOW) ? ROAD_GLOW : undefined;
          m.addLayer({ id: STRIP, type: 'fill', source: STRIP, paint: { 'fill-color': r.road.color, 'fill-opacity': 0 } }, below);
          m.addLayer({ id: STRIP_LINE, type: 'line', source: STRIP, paint: { 'line-color': CASE, 'line-width': 1, 'line-dasharray': [3, 2], 'line-opacity': 0 } }, below);
        }
        if (!m.getSource(PL)) m.addSource(PL, { type: 'geojson', data: dataUrl(`data/${place.id}/main-road-places.geojson`) });
        if (!m.getLayer(PL_ON)) {
          m.addLayer({ id: PL_OFF, type: 'circle', source: PL, filter: ['!', ['get', 'on']], paint: { 'circle-color': PLACE_OFF, 'circle-radius': 3, 'circle-stroke-color': '#ffffff', 'circle-stroke-width': 1, 'circle-opacity': 0, 'circle-stroke-opacity': 0, 'circle-pitch-alignment': 'viewport' } });
          m.addLayer({ id: PL_ON, type: 'circle', source: PL, filter: ['get', 'on'], paint: { 'circle-color': PLACE_ON, 'circle-radius': 4.5, 'circle-stroke-color': '#ffffff', 'circle-stroke-width': 1.5, 'circle-opacity': 0, 'circle-stroke-opacity': 0, 'circle-pitch-alignment': 'viewport' } });
        }
        m.setPaintProperty(STRIP, 'fill-opacity', 0.22 * pl.strip);
        m.setPaintProperty(STRIP_LINE, 'line-opacity', 0.55 * pl.strip);
        m.setPaintProperty(PL_OFF, 'circle-opacity', 0.85 * pl.off); m.setPaintProperty(PL_OFF, 'circle-stroke-opacity', 0.85 * pl.off);
        // The stagger: the places on the strip carry their order `k` (0.. west to east, main_road.py), shown below the share.
        m.setFilter(PL_ON, ['all', ['get', 'on'], ['<', ['get', 'k'], Math.ceil(pl.on * ON_MAX)]]);
        m.setPaintProperty(PL_ON, 'circle-opacity', pl.onAlpha); m.setPaintProperty(PL_ON, 'circle-stroke-opacity', pl.onAlpha);
        for (const id of [STRIP, STRIP_LINE, PL_OFF, PL_ON]) m.setLayoutProperty(id, 'visibility', 'visible');
      }
      if (!m.getSource(MARK)) {
        m.addSource(MARK, { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
        m.addLayer({ id: MARK, type: 'symbol', source: MARK, layout: { 'text-field': ['get', 't'], 'text-size': 14, 'text-font': ['Noto Sans Regular'], 'text-allow-overlap': true, 'text-offset': [0, -1.1] }, paint: { 'text-color': '#3a3a3a', 'text-halo-color': '#ffffff', 'text-halo-width': 1.4, 'text-opacity': 0.85 } });
      }
      (m.getSource(MARK) as import('maplibre-gl').GeoJSONSource).setData({ type: 'FeatureCollection', features: r.road.landmark ? [{ type: 'Feature', properties: { t: r.road.landmark.text }, geometry: { type: 'Point', coordinates: r.road.landmark.at } }] : [] });
      m.setLayoutProperty(MARK, 'visibility', 'visible');
      for (const id of [ROAD_GLOW, ROAD]) { m.setPaintProperty(id, 'line-gradient', gradient(r.road.color, r.road.share) as never); m.setLayoutProperty(id, 'visibility', 'visible'); }
      if (m.getLayer(ROAD_CASE)) { m.setPaintProperty(ROAD_CASE, 'line-gradient', gradient(CASE, r.road.share) as never); m.setLayoutProperty(ROAD_CASE, 'visibility', 'visible'); }
    }
    if (r.dorling) drawDorling(place.id, r.dorling);
  }
}
