// The 1955 sheet's elements as the map's own layers (core/sheet-life.ts), added when a step's look asks for them
// and taken off when it does not; the mass's extrusion joins the buildings' rise (map/building-rise.ts) and the
// portal filters it to the circle's outside (map/portal.ts OUTSIDE).
import type { Map as MLMap } from 'maplibre-gl';
import { fxOf } from '../core/fx';
import type { Place, Theme } from '../core/types';
import { addSource } from './style-layers';

export const MASS = 'fx:sheet-mass', MASS_LINE = 'fx:sheet-mass-outline', HOUSES = 'fx:sheet-houses', TREES = 'fx:sheet-trees';
export const SHEET_LIFE_LAYERS = [MASS, MASS_LINE, HOUSES, TREES];
const HATCH = 'fx:sheet-hatch';

/** The engraving's hatching as a pattern for the mass's walls: diagonal pen strokes in the ink on the paper. */
function hatchImage(m: MLMap, ink: string, paper: string, spacing: number, share: number) {
  if (m.hasImage(HATCH)) m.removeImage(HATCH);
  const n = 32, c = document.createElement('canvas'); c.width = n; c.height = n;
  const g = c.getContext('2d')!;
  g.fillStyle = paper; g.fillRect(0, 0, n, n);
  g.strokeStyle = ink; g.globalAlpha = share; g.lineWidth = 1.1; g.lineCap = 'butt';
  const step = Math.max(2, spacing);
  for (let d = -n; d < 2 * n; d += step) { g.beginPath(); g.moveTo(d, 0); g.lineTo(d + n, n); g.stroke(); }
  m.addImage(HATCH, g.getImageData(0, 0, n, n), { pixelRatio: 1 });
}
/** The paper's tone a little darker than the background, for the faces. */
function faceTone(bg: string, ink: string): string {
  const h = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
  const a = h(bg), b = h(ink); return '#' + a.map((v, i) => Math.round(v + (b[i] - v) * 0.18).toString(16).padStart(2, '0')).join('');
}

export function setSheetLife(m: MLMap, place: Place, theme: Theme, before?: string) {
  if (!m.getStyle()) return;
  const look = fxOf(theme).sheetLife;
  if (!look.enabled) { for (const id of SHEET_LIFE_LAYERS) if (m.getLayer(id)) m.removeLayer(id); return; }
  const ink = theme.palette.ink, mass = `${place.id}/${look.mass}`, marks = `${place.id}/${look.marks}`;
  const engraving = look.style === 'engraving', face = engraving ? faceTone(theme.palette.bg, ink) : ink;
  if (engraving) hatchImage(m, ink, faceTone(theme.palette.bg, ink), look.hatch, look.hatchInk);
  if (place.sources[look.mass]) addSource(m, place, look.mass);
  if (place.sources[look.marks]) addSource(m, place, look.marks);
  const at = before && m.getLayer(before) ? before : undefined;
  if (m.getSource(mass)) {
    // The height: the feature's own `h` (two tiers from a traced perimeter: the extent low, the dense blocks higher) or the look's.
    const height = ['coalesce', ['get', 'h'], look.height];
    const paint = engraving ? { 'fill-extrusion-color': face, 'fill-extrusion-pattern': HATCH, 'fill-extrusion-height': height, 'fill-extrusion-opacity': look.opacity, 'fill-extrusion-vertical-gradient': false } : { 'fill-extrusion-color': face, 'fill-extrusion-height': height, 'fill-extrusion-opacity': look.opacity, 'fill-extrusion-vertical-gradient': true };
    // The pattern cannot be unset on a live layer: a style change rebuilds the mass layer.
    const was = m.getLayer(MASS) ? ((m.getPaintProperty(MASS, 'fill-extrusion-pattern') ? 'engraving' : 'ink') as 'ink' | 'engraving') : null;
    if (was && was !== look.style) m.removeLayer(MASS);
    if (!m.getLayer(MASS)) m.addLayer({ id: MASS, type: 'fill-extrusion', source: mass, paint: paint as never }, at);
    else { m.setPaintProperty(MASS, 'fill-extrusion-color', face); m.setPaintProperty(MASS, 'fill-extrusion-opacity', look.opacity); }
    if (look.outline > 0) {
      if (!m.getLayer(MASS_LINE)) m.addLayer({ id: MASS_LINE, type: 'line', source: mass, paint: { 'line-color': ink, 'line-width': look.outline, 'line-opacity': 0.9 } }, at);
      else { m.setPaintProperty(MASS_LINE, 'line-color', ink); m.setPaintProperty(MASS_LINE, 'line-width', look.outline); }
    } else if (m.getLayer(MASS_LINE)) m.removeLayer(MASS_LINE);
  }
  if (m.getSource(marks) && look.markOpacity > 0) {
    if (!m.getLayer(HOUSES)) m.addLayer({ id: HOUSES, type: 'circle', source: marks, filter: ['==', ['get', 'kind'], 'house'], paint: { 'circle-radius': look.markSize, 'circle-color': ink, 'circle-opacity': look.markOpacity, 'circle-pitch-alignment': 'map' } }, at);
    if (!m.getLayer(TREES)) m.addLayer({ id: TREES, type: 'circle', source: marks, filter: ['==', ['get', 'kind'], 'tree'], paint: { 'circle-radius': look.markSize, 'circle-color': 'rgba(0,0,0,0)', 'circle-stroke-color': ink, 'circle-stroke-width': 0.9, 'circle-stroke-opacity': look.markOpacity, 'circle-pitch-alignment': 'map' } }, at);
  } else for (const id of [HOUSES, TREES]) if (m.getLayer(id)) m.removeLayer(id);
}
