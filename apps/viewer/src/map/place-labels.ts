// The place's own marks on the map: the neighbourhood boxes and labels, the outline mask and line, the landmarks.
import type { FeatureCollection } from 'geojson';
import type { ExpressionSpecification, Map as MLMap } from 'maplibre-gl';
import { putGeoJson } from './geojson-source';
import type { Place, Theme } from '../core/types';
import type { Outline } from '../core/boundary';
import { fxOf } from '../core/fx';
import { vectorSource } from './streets';

const SUBURB_CLASSES = ['suburb', 'neighbourhood', 'quarter'];

/** The theme's label box as a style image (added once per theme); its name. */
export function ensureBox(m: MLMap, theme: Theme): string {
  const box = `od-box-${theme.id}`;
  if (!m.hasImage(box)) m.addImage(box, boxImage(theme), { pixelRatio: 2, stretchX: [[8, 32]], stretchY: [[8, 32]], content: [8, 8, 32, 32] });
  return box;
}

/** A stretchable box for the neighbourhood labels (mono, uppercase, 1 px outline), drawn in the theme's colours. */
function boxImage(theme: Theme): ImageData {
  const ratio = 2; const size = 20 * ratio; const b = 1 * ratio;
  const c = document.createElement('canvas'); c.width = size; c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = theme.ui?.['surface-panel'] ?? theme.palette.bg;
  ctx.fillRect(0, 0, size, size);
  ctx.strokeStyle = theme.ui?.['border-strong'] ?? theme.palette.ink;
  ctx.lineWidth = b;
  ctx.strokeRect(b / 2, b / 2, size - b, size - b);
  return ctx.getImageData(0, 0, size, size);
}

/** Neighbourhood names in boxes, replacing the basemap's own suburb labels. */
export function addSuburbBoxes(m: MLMap, theme: Theme) {
  const source = vectorSource(m);
  if (!source || m.getLayer('fx:suburb')) return;
  const style = m.getStyle();
  const notSuburb: ExpressionSpecification = ['!', ['match', ['get', 'class'], SUBURB_CLASSES, true, false]];
  for (const l of style.layers) {
    if (l.type !== 'symbol' || !('source-layer' in l) || l['source-layer'] !== 'place') continue;
    m.setFilter(l.id, l.filter ? ['all', l.filter as ExpressionSpecification, notSuburb] : notSuburb);
  }
  const box = ensureBox(m, theme);
  const look = fxOf(theme).labels;
  m.addLayer({
    // discreet (boxes off): fewer names, only the larger districts (class suburb) and from a higher zoom
    id: 'fx:suburb', type: 'symbol', source, 'source-layer': 'place', minzoom: look.minzoom, maxzoom: 16,
    filter: suburbFilter(theme),
    layout: {
      'text-field': ['upcase', ['coalesce', ['get', 'name:latin'], ['get', 'name']]],
      'text-font': theme.fonts?.labels ?? ['Noto Sans Regular'],
      'text-size': fxOf(theme).labels.size,
      'text-letter-spacing': fxOf(theme).labels.letterSpacing,
      'text-max-width': 12,
      'icon-image': box,
      'icon-text-fit': 'both',
      'icon-text-fit-padding': [4, 8, 3, 8],
      'symbol-sort-key': ['coalesce', ['get', 'rank'], 10],
    },
    // born in the theme's final look (and hidden when the names are off): a paint set after addLayer runs a 300 ms
    // transition from the birth value, which showed the boxed, dark names for a moment at every step change
    paint: suburbPaint(theme),
  });
  if (fxOf(theme).labels.names === false) m.setLayoutProperty('fx:suburb', 'visibility', 'none');
  quietSuburb(m, theme);
}

/** The base map's district names drawn: all of them with the boxes, only the larger districts (class suburb) when discreet. */
export function suburbFilter(theme: Theme): ExpressionSpecification {
  const classes = fxOf(theme).labels.boxes === false ? ['suburb'] : SUBURB_CLASSES;
  return ['all', ['match', ['geometry-type'], ['Point', 'MultiPoint'], true, false], ['match', ['get', 'class'], classes, true, false]];
}

/** The discreet names sit under every data layer (a module's `od:` layers): the data's symbols are placed first. */
function underData(m: MLMap, id: string, theme: Theme) {
  if (fxOf(theme).labels.boxes !== false || !m.getLayer(id)) return;
  const firstData = m.getStyle().layers.find((l) => l.id.startsWith('od:'))?.id;
  if (firstData) m.moveLayer(id, firstData);
}

/** The halo of the discreet names: thin and white, the paper on a dark theme (white there would glow). */
export const discreetHalo = (theme: Theme) => (theme.mode === 'dark' ? theme.palette.bg : '#ffffff');

/** The label paints never transition: a theme or step change shows the new look on its first frame. */
const NO_FADE = { duration: 0, delay: 0 };
const INSTANT = { 'text-color-transition': NO_FADE, 'text-halo-color-transition': NO_FADE, 'text-halo-width-transition': NO_FADE, 'icon-opacity-transition': NO_FADE, 'text-opacity-transition': NO_FADE } as const;

/** The box opacity the THEME asks of the
 *  name layers now. map/base-labels.ts kept the first value it met (a boxed 0.94 from an earlier theme) and put it back on every
 *  style change, so the boxes returned on a quiet theme; it asks here instead. */
const iconNow = new Map<string, number>();
export const labelIconOf = (id: string): number | undefined => iconNow.get(id);

/** The basemap suburb names' paint for a theme (fx.labels.boxes false: plain quiet text with a paper halo, no box). */
export function suburbPaint(theme: Theme) {
  const look = fxOf(theme).labels, quiet = look.boxes === false;
  return {
    'text-color': (quiet && look.color) || (theme.ui?.['text-primary'] ?? theme.palette.ink),
    'icon-opacity': quiet ? 0 : 0.94,
    'text-opacity': quiet ? look.opacity : 1,
    'text-halo-color': quiet ? discreetHalo(theme) : theme.palette.bg,
    'text-halo-width': quiet ? 1 : 0,
    ...INSTANT,
  };
}

/** The basemap's suburb names follow the same look as the place's own
 *  (fx.labels.boxes false: plain quiet text, no box; fx.labels.names false: none). */
export function quietSuburb(m: MLMap, theme: Theme) {
  if (!m.getLayer('fx:suburb')) return;
  const paint = suburbPaint(theme);
  iconNow.set('fx:suburb', paint['icon-opacity']);
  for (const k of ['icon-opacity', 'text-opacity', 'text-color', 'text-halo-color', 'text-halo-width'] as const) m.setPaintProperty('fx:suburb', k, paint[k]);
  m.setFilter('fx:suburb', suburbFilter(theme));
  m.setLayerZoomRange('fx:suburb', fxOf(theme).labels.minzoom, 16);
  underData(m, 'fx:suburb', theme);
  if (fxOf(theme).labels.names === false) m.setLayoutProperty('fx:suburb', 'visibility', 'none');
}

/** The bubbles' collision twins (map/clip-declutter.ts) back on top, once a label layer was added above them; loaded
 *  only where a layer has a twin. */
function raiseBlocks(m: MLMap) {
  if (m.getStyle().layers.some((l) => l.id.endsWith(':block'))) void import('./clip-declutter').then((x) => x.raiseLabelBlocks(m));
}

/** Neighbourhood labels from the place's own areas, with the inspected layer's value under the name. They replace the
 *  basemap's suburb boxes while the place has them; the box image is the theme's. */
export function setSubunitLabels(m: MLMap, place: Place, theme: Theme, labels?: FeatureCollection) {
  const key = `${place.id}/subunit-labels`;
  const has = !!labels && labels.features.length > 0 && fxOf(theme).labels.names !== false;
  const names = fxOf(theme).labels.names !== false;
  if (m.getLayer('fx:suburb')) m.setLayoutProperty('fx:suburb', 'visibility', has || !names ? 'none' : 'visible');
  quietSuburb(m, theme);
  if (!has) { if (m.getLayer('fx:subunit')) m.setLayoutProperty('fx:subunit', 'visibility', 'none'); raiseBlocks(m); return; }
  putGeoJson(m, key, labels);
  const box = ensureBox(m, theme);
  // A theme may ask for the names without boxes, quiet and under the data (fx.labels.boxes false)
  const quiet = fxOf(theme).labels.boxes === false;
  const ink = (quiet && fxOf(theme).labels.color) || (theme.ui?.['text-primary'] ?? theme.palette.ink);
  iconNow.set('fx:subunit', quiet ? 0 : 0.94);
  if (!m.getLayer('fx:subunit')) {
    m.addLayer({
      id: 'fx:subunit', type: 'symbol', source: key, minzoom: fxOf(theme).labels.minzoom, maxzoom: 16.5,
      layout: {
        'text-field': ['format', ['upcase', ['get', 'name']], {}, '\n', {}, ['get', 'value'], { 'text-color': theme.ui?.['accent-primary'] ?? theme.palette.accent, 'font-scale': 1.1 }],
        'text-font': theme.fonts?.labels ?? ['Noto Sans Regular'],
        'text-size': fxOf(theme).labels.size,
        'text-letter-spacing': fxOf(theme).labels.letterSpacing,
        'text-line-height': 1.3,
        'text-max-width': 12,
        'text-justify': 'center',
        'icon-image': box,
        'icon-text-fit': 'both',
        'icon-text-fit-padding': [5, 8, 4, 8],
        'symbol-sort-key': ['get', 'rank'],
      },
      paint: { 'text-color': ink, 'icon-opacity': quiet ? 0 : 0.94, 'text-opacity': quiet ? fxOf(theme).labels.opacity : 1, 'text-halo-color': quiet ? discreetHalo(theme) : theme.palette.bg, 'text-halo-width': quiet ? 1 : 0, ...INSTANT },
    });
  } else {
    m.setLayoutProperty('fx:subunit', 'visibility', 'visible');
    m.setLayoutProperty('fx:subunit', 'icon-image', box);
    m.setPaintProperty('fx:subunit', 'text-color', ink);
    m.setPaintProperty('fx:subunit', 'icon-opacity', quiet ? 0 : 0.94);
    m.setPaintProperty('fx:subunit', 'text-halo-width', quiet ? 1 : 0);
    m.setPaintProperty('fx:subunit', 'text-halo-color', quiet ? discreetHalo(theme) : theme.palette.bg);
    m.setPaintProperty('fx:subunit', 'text-opacity', quiet ? fxOf(theme).labels.opacity : 1);
    m.setLayerZoomRange('fx:subunit', fxOf(theme).labels.minzoom, 16.5);
  }
  raiseBlocks(m);
  // the quiet names sit under every data layer (a module's `od:` layers), never over a symbol
  if (quiet) { const firstData = m.getStyle().layers.find((l) => l.id.startsWith('od:'))?.id; if (firstData) m.moveLayer('fx:subunit', firstData); }
}

/** The world outside the place outline dimmed (a story effect): a polygon with the outline as holes, in the theme's
 *  background, fading out as you zoom in. `null` removes it. */
export function setBoundaryMask(m: MLMap, place: Place, theme: Theme, outline: Outline | null, before?: string) {
  const id = 'fx:mask';
  const key = `${place.id}/mask`;
  if (!outline) { for (const l of [id, 'fx:mask-line']) if (m.getLayer(l)) m.setLayoutProperty(l, 'visibility', 'none'); return; }
  const world: [number, number][] = [[-180, -85], [180, -85], [180, 85], [-180, 85], [-180, -85]];
  const data: FeatureCollection = { type: 'FeatureCollection', features: [{ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [world, ...outline.rings] } }] };
  putGeoJson(m, key, data);
  if (!m.getLayer(id)) {
    m.addLayer({
      id, type: 'fill', source: key,
      // The world box stops at ±85° (Web Mercator),
      // so on the globe the polar cap past it stayed unmasked, darker; the mask now comes in from zoom 4 to 6 (none on
      // the whole globe), as before from the country down.
      paint: { 'fill-color': theme.palette.bg, 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 4, 0, 6, 0.6, 11, 0.6, 14, 0.45, 16, 0] },
    }, before);
    m.addLayer({ id: 'fx:mask-line', type: 'line', source: key, paint: { 'line-color': theme.palette.ink, 'line-opacity': 0.55, 'line-width': 1, 'line-dasharray': [3, 2] } }, before);
  } else {
    m.setLayoutProperty(id, 'visibility', 'visible');
    m.setPaintProperty(id, 'fill-color', theme.palette.bg);
    if (m.getLayer('fx:mask-line')) { m.setLayoutProperty('fx:mask-line', 'visibility', 'visible'); m.setPaintProperty('fx:mask-line', 'line-color', theme.palette.ink); }
  }
}

/** A subtle outline of the place (the city's border), on every view: a thin line and a soft glow under it, so the
 *  city reads as a shape without hiding what is around it (the forests, the neighbours). Off where the mask draws its
 *  own dashed line. */
export function setBoundaryLine(m: MLMap, place: Place, theme: Theme, outline: Outline | null, before?: string) {
  const key = `${place.id}/outline`;
  const ids = ['fx:outline-glow', 'fx:outline'];
  if (!outline) { for (const l of ids) if (m.getLayer(l)) m.setLayoutProperty(l, 'visibility', 'none'); return; }
  const data: FeatureCollection = { type: 'FeatureCollection', features: [{ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: outline.rings } }] };
  putGeoJson(m, key, data);
  const color = theme.ui?.['accent-secondary'] ?? theme.palette.accent;
  const dark = theme.mode === 'dark';
  if (!m.getLayer(ids[0])) {
    m.addLayer({ id: ids[0], type: 'line', source: key, layout: { 'line-join': 'round' },
      paint: { 'line-color': color, 'line-width': ['interpolate', ['linear'], ['zoom'], 9, 4, 14, 10], 'line-blur': ['interpolate', ['linear'], ['zoom'], 9, 3, 14, 8], 'line-opacity': dark ? 0.12 : 0.08 } }, before);
    m.addLayer({ id: ids[1], type: 'line', source: key, layout: { 'line-join': 'round' },
      paint: { 'line-color': color, 'line-width': ['interpolate', ['linear'], ['zoom'], 9, 0.6, 14, 1.2], 'line-opacity': dark ? 0.45 : 0.35 } }, before);
  } else {
    for (const l of ids) { m.setLayoutProperty(l, 'visibility', 'visible'); m.setPaintProperty(l, 'line-color', color); }
  }
}

/** Finish F2: a glow along the inside of the place's border (an inner glow): three
 *  soft lines offset inwards, fading away from the edge, over the mask or the plain outline. The offset's sign follows
 *  each ring's winding (MapLibre offsets to the right of the line), so the glow is always inside. */
export function ringInwardSign(ring: [number, number][]): number {
  let a = 0;
  for (let i = 0; i < ring.length - 1; i++) a += ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1];
  // Counter-clockwise (a > 0): the inside is on the left, a negative offset.
  return a > 0 ? -1 : 1;
}
export function setInnerGlow(m: MLMap, place: Place, theme: Theme, outline: Outline | null, before?: string) {
  const look = fxOf(theme).innerGlow;
  const key = `${place.id}/inner-glow`;
  const ids = [0, 1, 2].map((i) => `fx:inner-glow-${i}`);
  if (!outline || !look.enabled) { for (const l of ids) if (m.getLayer(l)) m.setLayoutProperty(l, 'visibility', 'none'); return; }
  putGeoJson(m, key, { type: 'FeatureCollection', features: outline.rings.map((ring) => ({ type: 'Feature', properties: { sign: ringInwardSign(ring as [number, number][]) }, geometry: { type: 'LineString', coordinates: ring } })) });
  const color = look.color || (theme.ui?.['accent-secondary'] ?? theme.palette.accent);
  const steps = [{ off: 0.35, w: 0.5, o: 0.5 }, { off: 1, w: 1.1, o: 0.22 }, { off: 2, w: 2.2, o: 0.1 }];
  steps.forEach((st, i) => {
    // Zoom must be the outer interpolate: the ring's sign goes inside each stop.
    const offset = ['interpolate', ['linear'], ['zoom'], 9, ['*', ['get', 'sign'], look.width * st.off * 0.4], 14, ['*', ['get', 'sign'], look.width * st.off]] as never;
    const paint = { 'line-color': color, 'line-width': ['interpolate', ['linear'], ['zoom'], 9, look.width * st.w * 0.4, 14, look.width * st.w] as never, 'line-blur': ['interpolate', ['linear'], ['zoom'], 9, look.width * st.w * 0.3, 14, look.width * st.w * 0.8] as never, 'line-offset': offset, 'line-opacity': st.o * look.strength };
    if (!m.getLayer(ids[i])) m.addLayer({ id: ids[i], type: 'line', source: key, layout: { 'line-join': 'round' }, paint }, before);
    else { m.setLayoutProperty(ids[i], 'visibility', 'visible'); for (const [k, v] of Object.entries(paint)) m.setPaintProperty(ids[i], k as never, v as never); }
  });
}

const landmarksSet = new WeakMap<MLMap, FeatureCollection>();

/** Landmarks with an icon and a name, at the zooms where the city is seen whole; icons from the Lucide set. */
export function setLandmarks(m: MLMap, place: Place, theme: Theme, fc?: FeatureCollection | null) {
  const key = `${place.id}/landmarks`;
  if (!fc) return;
  // The same landmarks again are not set again (each set reloads the source,
  // which kept the map from resting when this runs often)
  if (!(m.getSource(key) && landmarksSet.get(m) === fc)) { putGeoJson(m, key, fc); landmarksSet.set(m, fc); }
  if (m.getLayer('fx:landmarks')) { m.setLayoutProperty('fx:landmarks', 'icon-image', ['concat', 'lm-', ['get', 'kind'], `-${theme.id}`]); m.setPaintProperty('fx:landmarks', 'text-color', theme.ui?.['text-secondary'] ?? theme.palette.ink); return; }
  m.addLayer({
    id: 'fx:landmarks', type: 'symbol', source: key, minzoom: 10,
    layout: {
      'icon-image': ['concat', 'lm-', ['get', 'kind'], `-${theme.id}`], 'icon-size': 1, 'icon-allow-overlap': false, 'icon-optional': true,
      'text-field': ['get', 'name'], 'text-font': theme.fonts?.labels ?? ['Noto Sans Regular'], 'text-size': 10, 'text-letter-spacing': 0.06,
      'text-offset': [0, 1.2], 'text-anchor': 'top', 'text-max-width': 9, 'text-optional': true, 'symbol-sort-key': ['get', 'rank'],
    },
    paint: { 'text-color': theme.ui?.['text-secondary'] ?? theme.palette.ink, 'text-halo-color': theme.palette.bg, 'text-halo-width': 1.2 },
  });
}
