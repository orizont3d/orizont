// Two fill layers of our own (fx:census-a census, fx:census-b model) on a copy of the grid with each cell's centre
// longitude (`cx`, computed here once: data/ is read only); the wipe is a soft edge one column wide on `cx`; reduced
// motion is a uniform crossfade. The module's layer (od:recensamant) is faded out under them and back in for the
// gap.
import type { ExpressionSpecification, GeoJSONSource, Map as MLMap } from 'maplibre-gl';
import type { Place } from '../core/types';
import { dataUrl } from '@orizont3d/data/data';
import { onCensusWipe, RAMP, RAMP_MIN, RAMP_OPACITY, type CensusWipeDraw } from '../core/census-wipe';

const SRC = 'fx:census-wipe', A = 'fx:census-a', B = 'fx:census-b', MOD = 'od:recensamant', MOD_LINE = 'od:recensamant-contur';
/** The module's own fill-opacity (modules/recensamant/index.ts). */
const MOD_OPACITY = 0.6;

export const rampOf = (prop: 'census' | 'model'): ExpressionSpecification =>
  ['case', ['<', ['coalesce', ['get', prop], -1], RAMP_MIN], 'rgba(0,0,0,0)', ['interpolate', ['linear'], ['get', prop], ...RAMP.flat()]] as ExpressionSpecification;

type Grid = { west: number; east: number; col: number };

export function wireCensusWipe(m: MLMap, placeOf: () => Place | undefined) {
  let last: CensusWipeDraw | null = null, touched = false, pending = false, grid: Grid | null = null, gridOf = '';
  onCensusWipe((r) => { last = r; apply(r); });
  // A style rebuild (theme switch) adds the module's layer back at its own opacity: put the frame back on it.
  m.on('styledata', () => { if (last && m.getLayer(MOD) && m.getPaintProperty(MOD, 'fill-opacity') !== MOD_OPACITY * last.gap) apply(last); });

  function load(place: Place) {
    if (gridOf === place.id) return;
    gridOf = place.id; grid = null;
    void fetch(dataUrl(`data/${place.id}/census-grid.geojson`)).then((x) => x.json()).then((g: GeoJSON.FeatureCollection) => {
      if (gridOf !== place.id) return;
      let west = Infinity, east = -Infinity; const cols: number[] = [];
      const features = g.features.filter((f) => f.geometry?.type === 'Polygon').map((f) => {
        const ring = (f.geometry as GeoJSON.Polygon).coordinates[0], xs = ring.map((p) => p[0]);
        const lo = Math.min(...xs), hi = Math.max(...xs), cx = (lo + hi) / 2;
        west = Math.min(west, cx); east = Math.max(east, cx); cols.push(hi - lo);
        return { ...f, properties: { ...f.properties, cx } };
      });
      cols.sort((a, b) => a - b);
      grid = { west, east, col: cols[cols.length >> 1] ?? 0.013 };
      (m.getSource(SRC) as GeoJSONSource | undefined)?.setData({ type: 'FeatureCollection', features });
      apply(last);
    }).catch(() => { gridOf = ''; });
  }

  function apply(r: CensusWipeDraw | null) {
    const place = placeOf(); if (!place) return;
    if (!m.getStyle()) { if (!pending) { pending = true; m.once('idle', () => { pending = false; apply(last); }); } return; }
    if (!r) {
      for (const id of [A, B]) if (m.getLayer(id)) m.setLayoutProperty(id, 'visibility', 'none');
      if (touched && m.getLayer(MOD)) m.setPaintProperty(MOD, 'fill-opacity', MOD_OPACITY);
      touched = false;
      return;
    }
    touched = true;
    if (!m.getSource(SRC)) { m.addSource(SRC, { type: 'geojson', data: { type: 'FeatureCollection', features: [] } }); gridOf = ''; }
    load(place);
    const before = m.getLayer(MOD_LINE) ? MOD_LINE : undefined;
    if (!m.getLayer(A)) m.addLayer({ id: A, type: 'fill', source: SRC, paint: { 'fill-color': rampOf('census'), 'fill-opacity': 0 } }, before);
    if (!m.getLayer(B)) m.addLayer({ id: B, type: 'fill', source: SRC, paint: { 'fill-color': rampOf('model'), 'fill-opacity': 0 } }, before);
    // The module's outline stays over the cells (it comes back after a style rebuild above them, else move them under).
    if (before) { const o = m.getLayersOrder(); if (o.indexOf(B) > o.indexOf(before)) { m.moveLayer(A, before); m.moveLayer(B, before); } }
    if (m.getLayer(MOD)) m.setPaintProperty(MOD, 'fill-opacity', MOD_OPACITY * r.gap);
    const k = RAMP_OPACITY * (1 - r.gap);
    if (k <= 0.001 || !grid) { for (const id of [A, B]) m.setLayoutProperty(id, 'visibility', 'none'); return; }
    let a: number | ExpressionSpecification, b: number | ExpressionSpecification;
    if (r.reduced || r.wipeX <= 0 || r.wipeX >= 1) { a = k * (1 - r.wipeX); b = k * r.wipeX; }
    else {
      // The edge X sweeps from the first column's centre to one column past the last: a cell is all census east of
      // X, all model one column west of it, blended in between.
      const X = grid.west + r.wipeX * (grid.east - grid.west + grid.col), w = grid.col;
      a = ['*', k, ['interpolate', ['linear'], ['get', 'cx'], X - w, 0, X, 1]];
      b = ['*', k, ['interpolate', ['linear'], ['get', 'cx'], X - w, 1, X, 0]];
    }
    m.setPaintProperty(A, 'fill-opacity', a as never); m.setPaintProperty(B, 'fill-opacity', b as never);
    m.setLayoutProperty(A, 'visibility', typeof a === 'number' && a <= 0.001 ? 'none' : 'visible');
    m.setLayoutProperty(B, 'visibility', typeof b === 'number' && b <= 0.001 ? 'none' : 'visible');
  }
}
