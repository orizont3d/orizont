// The story step's marks on the map (moved out of atmosphere.ts): the warm halo under the focus, the distance
// rings with their km, the callouts in boxes or pills on their stalks and the pulse rings on the shared clock.
import { distortedLookNow } from '../core/distorted-pixels';
import { ensureDistortedPixels } from './distorted-pixels-layer';
import { ensureWindGl, windGlLookNow } from './windgl-layer';
import type { FeatureCollection } from 'geojson';
import type { Map as MLMap } from 'maplibre-gl';
import { putGeoJson } from './geojson-source';
import { animSeconds } from '../core/anim-clock';
import { fxOf } from '../core/fx';
import { ringAt, type PulseLook } from '../core/pulse';
import type { Place, Theme } from '../core/types';
import { firstLabel } from './streets';
import { ensureBox } from './place-labels';
import { prefersReducedMotion } from '../core/motion';
import { canvasImage } from './canvas-image';
import { pillImage as readoutPillImage, reticleImage } from './node-hud-draw';

/** Each readout pill's image (its two lines drawn once, named by them) on its feature as `img`. */
function withPillImages(m: MLMap, fc: FeatureCollection): FeatureCollection {
  if (!fc.features.some((f) => f.properties?.kind === 'tpill')) return fc;
  return { ...fc, features: fc.features.map((f) => {
    if (f.properties?.kind !== 'tpill') return f;
    const l1 = String(f.properties.l1 ?? ''), l2 = String(f.properties.l2 ?? ''), l3 = String(f.properties.l3 ?? ''), side = f.properties.side === 'left' ? 'left' : 'right';
    const img = `od-tpill-${hashText(`${l1}|${l2}|${l3}|${side}`)}`;
    if (!m.hasImage(img)) m.addImage(img, readoutPillImage(l3 ? [l1, l2, l3] : [l1, l2], side), { pixelRatio: 2 });
    return { ...f, properties: { ...f.properties, img } };
  }) };
}
const hashText = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h >>> 0).toString(36); };

/** A sign's place under its point, one row per sign (core/story-fx.ts `row`). */
const SIGN_ROW = ['match', ['get', 'row'], 0, ['literal', [0, 0.9]], 1, ['literal', [0, 2.15]], ['literal', [0, 3.4]]] as never;

/** The node's signs under the data: below the scenario's ribbons when they are on the map. */
export function tuckNodeSigns(m: MLMap) {
  if (!m.getLayer('three:traffic-sumo')) return;
  for (const id of ['fx:story-tland-glow', 'fx:story-tland']) if (m.getLayer(id)) m.moveLayer(id, 'three:traffic-sumo');
}

/** The callout as a pill: the same panel colours, the ends fully round. Stretched in the middle only. */
function pillImage(theme: Theme): ImageData {
  const ratio = 2; const h = 24 * ratio; const w = 48 * ratio; const b = 1 * ratio;
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.beginPath(); ctx.roundRect(b / 2, b / 2, w - b, h - b, (h - b) / 2);
  ctx.fillStyle = theme.ui?.['surface-panel'] ?? theme.palette.bg; ctx.fill();
  ctx.strokeStyle = theme.ui?.['border-strong'] ?? theme.palette.ink; ctx.lineWidth = b; ctx.stroke();
  return ctx.getImageData(0, 0, w, h);
}

/** F26: the label's white box with a dark border (the monuments after the printed atlases), the same on every theme. */
function paperImage(): ImageData {
  const ratio = 2; const size = 20 * ratio; const b = 1 * ratio;
  const c = document.createElement('canvas'); c.width = size; c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, size, size);
  ctx.strokeStyle = '#1d1d24'; ctx.lineWidth = b; ctx.strokeRect(b / 2, b / 2, size - b, size - b);
  return ctx.getImageData(0, 0, size, size);
}

/** The lollipop's stalk: a thin white line `px` tall (an SDF, so the layer colours it), its foot on the point. */
function stalkImage(px: number): ImageData {
  const ratio = 2; const w = 6 * ratio; const h = Math.max(2, Math.round(px)) * ratio;
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#ffffff'; ctx.fillRect(w / 2 - ratio * 0.75, 0, ratio * 1.5, h);
  return ctx.getImageData(0, 0, w, h);
}

/** The story step's marks: a warm halo under the focus, distance rings with their km, and callouts in boxes. */
/** ?fxdebug=1: what the story's marks source holds now, by kind */
export const marksDbg = { kinds: {} as Record<string, number>, sets: 0 };
export function setStoryFx(m: MLMap, place: Place, theme: Theme, fx?: FeatureCollection) {
  const key = `${place.id}/story-fx`;
  const data: FeatureCollection = withPillImages(m, fx ?? { type: 'FeatureCollection', features: [] });
  putGeoJson(m, key, data);
  { const c: Record<string, number> = {}; for (const f of data.features) { const k = String((f.properties as { kind?: string } | null)?.kind ?? '?'); c[k] = (c[k] ?? 0) + 1; } marksDbg.kinds = c; marksDbg.sets++; }
  // A style rebuilt drops the custom layer of the pixel-block passage; it comes back on top while a step asks for it
  if (distortedLookNow()) ensureDistortedPixels(m);
  if (windGlLookNow()) ensureWindGl(m, place.id);
  const accent = theme.ui?.['accent-graphic'] ?? theme.palette.accent;
  const box = ensureBox(m, theme);
  // Lollipop pins: the callout lifted on a stalk, in a pill; stalk 0 and no pill = today's box on the point.
  const pins = fxOf(theme).pins;
  const pill = `od-pill-${theme.id}`;
  if (pins.pill && !m.hasImage(pill)) m.addImage(pill, pillImage(theme), { pixelRatio: 2, stretchX: [[24, 72]], content: [16, 6, 80, 42] });
  if (pins.paper && !m.hasImage('od-paper')) m.addImage('od-paper', paperImage(), { pixelRatio: 2, stretchX: [[8, 32]], stretchY: [[8, 32]], content: [8, 8, 32, 32] });
  const frame = pins.paper ? 'od-paper' : pins.pill ? pill : box;
  const labelInk = pins.paper ? '#1d1d24' : theme.ui?.['text-primary'] ?? theme.palette.ink;
  const valueInk = pins.paper ? '#1d1d24' : accent;
  const field = ['format', ['upcase', ['get', 'label']], {}, '\n', {}, ['get', 'value'], { 'text-color': valueInk, 'font-scale': 1.15 }] as never;
  const lift = Math.max(0, pins.stalk);
  if (!m.getLayer('fx:story-focus')) {
    const before = firstLabel(m);
    m.addLayer({ id: 'fx:story-focus', type: 'circle', source: key, filter: ['==', ['get', 'kind'], 'focus'],
      paint: { 'circle-color': accent, 'circle-blur': fxOf(theme).story.focusBlur, 'circle-opacity': fxOf(theme).story.focusOpacity, 'circle-radius': ['interpolate', ['exponential', 1.6], ['zoom'], 11, 30, 14, 120, 17, 400] } }, before);
    m.addLayer({ id: 'fx:story-ring', type: 'line', source: key, filter: ['==', ['get', 'kind'], 'ring'],
      paint: { 'line-color': theme.ui?.['accent-secondary'] ?? theme.palette.ink, 'line-width': 1, 'line-opacity': fxOf(theme).story.lineOpacity, 'line-dasharray': [4, 3] } }, before);
    m.addLayer({ id: 'fx:story-ring-label', type: 'symbol', source: key, filter: ['==', ['get', 'kind'], 'ring'],
      layout: { 'symbol-placement': 'line', 'text-field': ['get', 'label'], 'text-font': theme.fonts?.labels ?? ['Noto Sans Regular'], 'text-size': 10, 'text-letter-spacing': 0.1, 'symbol-spacing': 600 },
      paint: { 'text-color': theme.ui?.['accent-secondary'] ?? theme.palette.ink, 'text-halo-color': theme.palette.bg, 'text-halo-width': 1.2 } });
    m.addLayer({ id: 'fx:story-callout', type: 'symbol', source: key, filter: ['==', ['get', 'kind'], 'callout'],
      layout: { 'text-field': field,
        'text-font': theme.fonts?.labels ?? ['Noto Sans Regular'], 'text-size': 10.5, 'text-letter-spacing': 0.12, 'text-line-height': 1.3, 'text-max-width': 12, 'text-justify': 'center',
        'text-offset': [0, -1.6 - lift / 10.5], 'text-anchor': 'bottom', 'icon-image': frame, 'icon-text-fit': 'both', 'icon-text-fit-padding': pins.pill && !pins.paper ? [5, 12, 4, 12] : [5, 8, 4, 8], 'icon-anchor': 'bottom', 'icon-offset': [0, -8 - lift], 'text-allow-overlap': true, 'icon-allow-overlap': true },
      paint: { 'text-color': labelInk } });
    if (lift > 0) {
      const stalk = `od-stalk-${Math.round(lift + 8)}`;
      if (!m.hasImage(stalk)) m.addImage(stalk, stalkImage(lift + 8), { pixelRatio: 2, sdf: true });
      m.addLayer({ id: 'fx:story-callout-stalk', type: 'symbol', source: key, filter: ['==', ['get', 'kind'], 'callout'],
        layout: { 'icon-image': stalk, 'icon-anchor': 'bottom', 'icon-allow-overlap': true, 'icon-ignore-placement': true },
        paint: { 'icon-color': pins.stalkColor || accent, 'icon-opacity': pins.stalkOpacity } }, 'fx:story-callout');
    }
    m.addLayer({ id: 'fx:story-callout-pin', type: 'circle', source: key, filter: ['==', ['get', 'kind'], 'callout'],
      paint: { 'circle-radius': 3, 'circle-color': accent, 'circle-stroke-color': theme.palette.bg, 'circle-stroke-width': 1.5 } });
  } else {
    m.setPaintProperty('fx:story-focus', 'circle-color', accent);
    m.setLayoutProperty('fx:story-callout', 'icon-image', frame);
    m.setLayoutProperty('fx:story-callout', 'text-field', field);
    m.setPaintProperty('fx:story-callout', 'text-color', labelInk);
  }
  // The hook's markers, a filled dot in the graphic accent with a ring of the paper, over everything else.
  if (!m.getLayer('fx:story-hook')) m.addLayer({ id: 'fx:story-hook', type: 'circle', source: key, filter: ['==', ['get', 'kind'], 'hook'],
    paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 11, 6, 15, 11], 'circle-color': accent, 'circle-stroke-color': theme.palette.bg, 'circle-stroke-width': 2, 'circle-pitch-alignment': 'viewport' } });
  else m.setPaintProperty('fx:story-hook', 'circle-color', accent);
  // The quiz's legs and numbered stops, in the walking map's look (its styles.css: ink stops, the next one coral,
  // the visited ones sea teal, white rims; the route a white casing under a dashed sea line, walked solid).
  const Q = { ink: '#0f2a3a', sea: '#0e7c86', coral: '#e2603c' };
  if (!m.getLayer('fx:story-leg')) {
    m.addLayer({ id: 'fx:story-leg-casing', type: 'line', source: key, filter: ['==', ['get', 'kind'], 'leg'],
      layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': '#ffffff', 'line-width': 9 } }, 'fx:story-hook');
    m.addLayer({ id: 'fx:story-leg', type: 'line', source: key, filter: ['all', ['==', ['get', 'kind'], 'leg'], ['!', ['get', 'done']]],
      layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': Q.sea, 'line-width': 5, 'line-dasharray': [1.2, 1.4] } }, 'fx:story-hook');
    m.addLayer({ id: 'fx:story-leg-done', type: 'line', source: key, filter: ['all', ['==', ['get', 'kind'], 'leg'], ['get', 'done']],
      layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': Q.sea, 'line-width': 6 } }, 'fx:story-hook');
    // the development map's amenity dots, its own category colours (its POI_CATEGORIES), under the stops
    m.addLayer({ id: 'fx:story-near', type: 'circle', source: key, filter: ['==', ['get', 'kind'], 'near'],
      paint: { 'circle-radius': 6, 'circle-color': ['match', ['get', 'cat'], 'transit', '#5d8fc9', 'school', '#c0662b', 'park', '#3c9a52', 'grocery', '#9a5bc4', 'pharmacy', '#c23b55', 'library', '#6b6f2a', '#5d8fc9'], 'circle-stroke-color': '#ffffff', 'circle-stroke-width': 1.5, 'circle-pitch-alignment': 'viewport' } });
    m.addLayer({ id: 'fx:story-stop', type: 'circle', source: key, filter: ['==', ['get', 'kind'], 'stop'],
      paint: { 'circle-radius': ['match', ['get', 'state'], 'active', 17, 15], 'circle-color': ['match', ['get', 'state'], 'done', Q.sea, 'active', Q.coral, Q.ink],
        'circle-stroke-color': '#ffffff', 'circle-stroke-width': 2, 'circle-pitch-alignment': 'viewport' } });
    m.addLayer({ id: 'fx:story-stop-n', type: 'symbol', source: key, filter: ['==', ['get', 'kind'], 'stop'],
      layout: { 'text-field': ['get', 'n'], 'text-font': theme.fonts?.labels ?? ['Noto Sans Regular'], 'text-size': 12, 'text-allow-overlap': true, 'text-ignore-placement': true },
      paint: { 'text-color': '#ffffff' } });
    m.addLayer({ id: 'fx:story-stop-name', type: 'symbol', source: key, filter: ['all', ['==', ['get', 'kind'], 'stop'], ['!=', ['get', 'name'], '']],
      layout: { 'text-field': ['get', 'name'], 'text-font': theme.fonts?.labels ?? ['Noto Sans Regular'], 'text-size': 11, 'text-offset': [0, 1.9], 'text-anchor': 'top', 'text-allow-overlap': true, 'icon-image': box, 'icon-text-fit': 'both', 'icon-text-fit-padding': [3, 7, 3, 7], 'icon-allow-overlap': true },
      paint: { 'text-color': Q.ink } });
  }
  // The walkthrough's "+" hotspot on the map where the story goes inside: a faint outer ring, a dark disc with
  // a white rim, the "+", its label in a dark pill under it
  if (!m.getLayer('fx:story-enter')) {
    m.addLayer({ id: 'fx:story-enter-ring', type: 'circle', source: key, filter: ['==', ['get', 'kind'], 'enter'],
      paint: { 'circle-radius': 26, 'circle-color': 'rgba(0,0,0,0)', 'circle-stroke-color': '#ffffff', 'circle-stroke-width': 1.5, 'circle-stroke-opacity': 0.55, 'circle-pitch-alignment': 'viewport' } });
    m.addLayer({ id: 'fx:story-enter', type: 'circle', source: key, filter: ['==', ['get', 'kind'], 'enter'],
      paint: { 'circle-radius': 16, 'circle-color': 'rgba(23, 36, 43, 0.72)', 'circle-stroke-color': '#ffffff', 'circle-stroke-width': 2, 'circle-pitch-alignment': 'viewport' } });
    m.addLayer({ id: 'fx:story-enter-plus', type: 'symbol', source: key, filter: ['==', ['get', 'kind'], 'enter'],
      layout: { 'text-field': ['format', '+', { 'font-scale': 1.6 }, '\n', {}, ['get', 'label'], { 'font-scale': 0.85 }], 'text-font': theme.fonts?.labels ?? ['Noto Sans Regular'], 'text-size': 13, 'text-line-height': 2.6, 'text-offset': [0, 1.15], 'text-allow-overlap': true, 'text-ignore-placement': true },
      paint: { 'text-color': '#ffffff', 'text-halo-color': 'rgba(23, 36, 43, 0.85)', 'text-halo-width': 2.5 } });
  }
  // The quiz's click point on the building: a coral disc with a white rim and a "?", a faint ring round it
  if (!m.getLayer('fx:story-ask')) {
    m.addLayer({ id: 'fx:story-ask-ring', type: 'circle', source: key, filter: ['==', ['get', 'kind'], 'ask'],
      paint: { 'circle-radius': 24, 'circle-color': 'rgba(0,0,0,0)', 'circle-stroke-color': '#ffffff', 'circle-stroke-width': 1.5, 'circle-stroke-opacity': 0.6, 'circle-pitch-alignment': 'viewport' } });
    m.addLayer({ id: 'fx:story-ask', type: 'circle', source: key, filter: ['==', ['get', 'kind'], 'ask'],
      paint: { 'circle-radius': 15, 'circle-color': '#e2603c', 'circle-stroke-color': '#ffffff', 'circle-stroke-width': 2.5, 'circle-pitch-alignment': 'viewport' } });
    m.addLayer({ id: 'fx:story-ask-q', type: 'symbol', source: key, filter: ['==', ['get', 'kind'], 'ask'],
      layout: { 'text-field': '?', 'text-font': theme.fonts?.labels ?? ['Noto Sans Regular'], 'text-size': 19, 'text-allow-overlap': true, 'text-ignore-placement': true },
      paint: { 'text-color': '#ffffff' } });
  }
  // Handwritten notes, only when the step has some (their font and layer in a lazy chunk).
  if (data.features.some((f) => f.properties?.kind === 'note') || m.getLayer('fx:story-note')) void import('./hand-notes').then((x) => x.setHandNotes(m, key, theme));
  // Pulse rings on the focus: an animated icon on the shared clock, so a clip shows the same rings every time. The
  // rings are opaque strokes on no fill (the ribbons show through the hole, nothing is dimmed); the landmark is a
  // small gray name under the data; the cursor is a small filled circle that presses.
  if (!m.getLayer('fx:story-tnode')) {
    const before = firstLabel(m);
    m.addLayer({ id: 'fx:story-tland-glow', type: 'symbol', source: key, filter: ['==', ['get', 'kind'], 'tland'],
      layout: { 'text-field': ['get', 'label'], 'text-font': theme.fonts?.labels ?? ['Noto Sans Regular'], 'text-size': 11, 'text-letter-spacing': 0.06, 'text-offset': SIGN_ROW, 'text-anchor': 'top-left', 'text-optional': true, 'text-allow-overlap': true },
      paint: { 'text-color': '#7d8796', 'text-halo-color': '#7d8796', 'text-halo-width': 3, 'text-halo-blur': 4 } }, before);
    m.addLayer({ id: 'fx:story-tland', type: 'symbol', source: key, filter: ['==', ['get', 'kind'], 'tland'],
      layout: { 'text-field': ['get', 'label'], 'text-font': theme.fonts?.labels ?? ['Noto Sans Regular'], 'text-size': 11, 'text-letter-spacing': 0.06, 'text-offset': SIGN_ROW, 'text-anchor': 'top-left', 'text-optional': true, 'text-allow-overlap': true },
      paint: { 'text-color': '#eef1f5', 'text-halo-color': '#0b0e14', 'text-halo-width': 1 } }, before);
    // The queue on its arm (grown by map/node-click.ts), under the rings; the level of service beside them.
    m.addLayer({ id: 'fx:story-tqueue', type: 'line', source: key, filter: ['all', ['==', ['get', 'kind'], 'tqueue'], ['<=', ['get', 'p'], 1]],
      layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': ['coalesce', ['get', 'color'], '#ff4fd8'], 'line-width': ['interpolate', ['linear'], ['zoom'], 12, 9, 16, 18], 'line-opacity': 0.95 } }, before);
    // E29: three shapes: the routes a line, a route outside the band a broken line, the study's sections a row of beads.
    for (const [id, shape, dash] of [['fx:story-tcheck', 'line', null], ['fx:story-tcheck-dash', 'dash', [2, 1.6]], ['fx:story-tcheck-dots', 'dots', [0, 1.8]]] as const)
      m.addLayer({ id, type: 'line', source: key, filter: ['all', ['==', ['get', 'kind'], 'tcheck'], ['==', ['get', 'shape'], shape], ['<=', ['get', 'at'], 1e9]],
        layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': ['get', 'color'], 'line-width': ['get', 'width'], 'line-opacity': 0.95, ...(dash ? { 'line-dasharray': [...dash] } : {}) } }, before);
    // E32: the names white with a halo, 18 px, placed where they do not collide (an anchor of four). The check's flows
    // as bars standing on their sections (grown by map/node-click.ts), one label over the tallest
    m.addLayer({ id: 'fx:story-tbar', type: 'fill-extrusion', source: key, filter: ['==', ['get', 'kind'], 'tbar'],
      paint: { 'fill-extrusion-color': ['get', 'color'], 'fill-extrusion-height': ['get', 'h'], 'fill-extrusion-base': 0, 'fill-extrusion-opacity': 0.95, 'fill-extrusion-vertical-gradient': false } });
    m.addLayer({ id: 'fx:story-tbarlab', type: 'symbol', source: key, filter: ['all', ['==', ['get', 'kind'], 'tbarlab'], ['<=', ['get', 'at'], 1e9]],
      layout: { 'text-field': ['get', 'label'], 'text-font': theme.fonts?.labels ?? ['Noto Sans Regular'], 'text-size': 22, 'text-anchor': 'bottom', 'text-offset': ['get', 'off'], 'text-max-width': 16, 'text-allow-overlap': true, 'text-ignore-placement': true },
      paint: { 'text-color': '#f2f0ea', 'text-halo-color': '#0b0e14', 'text-halo-width': 2, 'text-translate': [0, 0] } });
    // A label the baker placed (labelAt) at its own point, centred, always drawn, its short leader under it.
    m.addLayer({ id: 'fx:story-tchecklead', type: 'line', source: key, filter: ['all', ['==', ['get', 'kind'], 'tchecklead'], ['<=', ['get', 'at'], 1e9]],
      layout: { 'line-cap': 'round' }, paint: { 'line-color': '#9aa3ad', 'line-width': 1.2, 'line-opacity': 0.9 } }, before);
    m.addLayer({ id: 'fx:story-tchecklabfix', type: 'symbol', source: key, filter: ['all', ['==', ['get', 'kind'], 'tchecklabfix'], ['<=', ['get', 'at'], 1e9]],
      layout: { 'text-field': ['get', 'label'], 'text-font': theme.fonts?.labels ?? ['Noto Sans Regular'], 'text-size': 17, 'text-anchor': 'center', 'text-allow-overlap': true, 'text-ignore-placement': true, 'text-max-width': 30 },
      paint: { 'text-color': '#f2f0ea', 'text-halo-color': '#0b0e14', 'text-halo-width': 2 } });
    m.addLayer({ id: 'fx:story-tchecklab', type: 'symbol', source: key, filter: ['all', ['==', ['get', 'kind'], 'tchecklab'], ['<=', ['get', 'at'], 1e9]],
      layout: { 'text-field': ['get', 'label'], 'text-font': theme.fonts?.labels ?? ['Noto Sans Regular'], 'text-size': 18, 'text-variable-anchor': ['left', 'right', 'top', 'bottom'], 'text-radial-offset': 0.8, 'text-allow-overlap': false, 'text-padding': 4 },
      paint: { 'text-color': '#f2f0ea', 'text-halo-color': '#0b0e14', 'text-halo-width': 2 } });
    // The strong grade left of its node, clear of the queue's label up the arm east
    m.addLayer({ id: 'fx:story-tlos', type: 'symbol', source: key, filter: ['==', ['get', 'kind'], 'tlos'],
      layout: { 'text-field': ['get', 'label'], 'text-font': theme.fonts?.labels ?? ['Noto Sans Regular'], 'text-size': ['case', ['get', 'strong'], 22, ['get', 'small'], 15, 18], 'text-anchor': ['case', ['get', 'above'], 'bottom', ['get', 'strong'], 'right', 'left'], 'text-justify': ['case', ['get', 'above'], 'center', ['get', 'strong'], 'right', 'left'], 'text-offset': ['case', ['get', 'small'], ['literal', [1.6, 0]], ['get', 'above'], ['literal', [0, -1.1]], ['get', 'strong'], ['literal', [-1.4, 0]], ['literal', [1.4, 0]]], 'text-allow-overlap': true, 'text-ignore-placement': true },
      // The names and rings fade out as the ending rises (they piled up on each other)
      paint: { 'text-color': '#ffffff', 'text-halo-color': '#0b0e14', 'text-halo-width': 1.5, 'text-opacity': ['interpolate', ['linear'], ['zoom'], 11.5, 0, 12.2, 1] as never } });
    // The grade large inside its ring (22 px at 1080), centred
    m.addLayer({ id: 'fx:story-tlosletter', type: 'symbol', source: key, filter: ['==', ['get', 'kind'], 'tlosletter'],
      layout: { 'text-field': ['get', 'label'], 'text-font': theme.fonts?.labels ?? ['Noto Sans Regular'], 'text-size': 22, 'text-anchor': 'center', 'text-allow-overlap': true, 'text-ignore-placement': true },
      paint: { 'text-color': '#f2f0ea', 'text-halo-color': '#0b0e14', 'text-halo-width': 1.5, 'text-opacity': ['interpolate', ['linear'], ['zoom'], 11.5, 0, 12.2, 1] as never } });
    m.addLayer({ id: 'fx:story-tnode', type: 'circle', source: key, filter: ['==', ['get', 'kind'], 'tnode'],
      paint: { 'circle-radius': ['case', ['get', 'active'], 20, ['get', 'big'], 17, 9], 'circle-opacity': 0, 'circle-stroke-opacity': ['interpolate', ['linear'], ['zoom'], 11.5, 0, 12.2, 1] as never,
        'circle-stroke-color': ['coalesce', ['get', 'color'], '#ffffff'], 'circle-stroke-width': ['case', ['get', 'active'], 4, 1.5], 'circle-pitch-alignment': 'map' } });
    m.addLayer({ id: 'fx:story-cworld', type: 'line', source: key, filter: ['==', ['get', 'kind'], 'cworld'], layout: { 'line-join': 'round', 'line-cap': 'round' },
      paint: { 'line-color': '#ffffff', 'line-width': 1, 'line-opacity': ['case', ['get', 'ro'], 0.55, 0.3] } });
    m.addLayer({ id: 'fx:story-ctraj', type: 'line', source: key, filter: ['==', ['get', 'kind'], 'ctraj'], layout: { 'line-join': 'round', 'line-cap': 'round' },
      paint: { 'line-color': '#e8d27a', 'line-width': 1.2, 'line-opacity': 0 } });
    m.addLayer({ id: 'fx:story-cline', type: 'line', source: key, filter: ['==', ['get', 'kind'], 'cline'], layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': '#ffffff', 'line-width': 1 } });
    m.addLayer({ id: 'fx:story-cdust', type: 'circle', source: key, filter: ['==', ['get', 'kind'], 'cdust'],
      paint: { 'circle-radius': 1.2, 'circle-color': '#c3ad33', 'circle-opacity': 0.22, 'circle-blur': 0.4, 'circle-pitch-alignment': 'map' } });
    m.addLayer({ id: 'fx:story-chalo', type: 'circle', source: key, filter: ['match', ['get', 'kind'], ['cstar', 'cfest'], true, false],
      paint: { 'circle-radius': ['get', 'halo'], 'circle-color': ['get', 'color'], 'circle-opacity': ['*', 0.22, ['get', 'a']], 'circle-blur': 1, 'circle-pitch-alignment': 'map' } });
    m.addLayer({ id: 'fx:story-cring', type: 'circle', source: key, filter: ['all', ['==', ['get', 'kind'], 'cfest'], ['==', ['get', 'ring'], 1]],
      paint: { 'circle-radius': ['get', 'halo'], 'circle-color': 'rgba(0,0,0,0)', 'circle-stroke-color': ['get', 'color'], 'circle-stroke-width': 1.5, 'circle-stroke-opacity': 0, 'circle-pitch-alignment': 'map' } });
    // Van Gogh's stars: rings made of short brush strokes turning slowly around the core (one image drawn once, its
    // size the star's halo, turned on the clip's clock in map/node-click.ts); aspect, not data
    if (!m.hasImage('vg-swirl')) m.addImage('vg-swirl', swirlImage(), { pixelRatio: 2 });
    m.addLayer({ id: 'fx:story-cswirl', type: 'symbol', source: key, filter: ['match', ['get', 'kind'], ['cstar', 'cfest'], true, false],
      layout: { 'icon-image': 'vg-swirl', 'icon-size': ['/', ['get', 'halo'], 32], 'icon-rotation-alignment': 'map', 'icon-allow-overlap': true, 'icon-ignore-placement': true },
      paint: { 'icon-opacity': ['get', 'a'] } });
    m.addLayer({ id: 'fx:story-ccore', type: 'circle', source: key, filter: ['match', ['get', 'kind'], ['cstar', 'cfest'], true, false],
      paint: { 'circle-radius': ['get', 'r'], 'circle-color': '#fffbea', 'circle-opacity': ['get', 'a'], 'circle-blur': 0.35, 'circle-stroke-color': ['get', 'color'], 'circle-stroke-width': 1.2, 'circle-stroke-opacity': 0.8, 'circle-pitch-alignment': 'map' } });
    m.addLayer({ id: 'fx:story-csparkdim', type: 'circle', source: key, filter: ['==', ['get', 'kind'], 'cspark'],
      paint: { 'circle-radius': ['*', 1.6, ['get', 'r']], 'circle-color': '#1b1b1f', 'circle-blur': 0.5, 'circle-opacity': 0, 'circle-pitch-alignment': 'map' } });
    m.addLayer({ id: 'fx:story-cfestlab', type: 'symbol', source: key, filter: ['==', ['get', 'kind'], 'cfestlab'],
      layout: { 'text-field': ['format', ['get', 'label'], { 'font-scale': 1 }, ['case', ['==', ['get', 'size'], ''], '', ['concat', '\n', ['get', 'size']]], { 'font-scale': 0.85 }],
        'text-font': theme.fonts?.labels ?? ['Noto Sans Regular'], 'text-size': 20, 'text-anchor': 'left', 'text-justify': 'left', 'text-offset': [1.1, 0], 'text-allow-overlap': true, 'text-ignore-placement': true, 'text-letter-spacing': 0.04 },
      paint: { 'text-color': '#fdedd3', 'text-halo-color': '#0b0e14', 'text-halo-width': 1.5, 'text-opacity': 0 } });
    // The reticle on the active node (after fx.hud's viewfinder), neutral white, upright on the screen
    if (!m.hasImage('od-treticle')) m.addImage('od-treticle', reticleImage(), { pixelRatio: 2 });
    m.addLayer({ id: 'fx:story-treticle', type: 'symbol', source: key, filter: ['==', ['get', 'kind'], 'treticle'],
      layout: { 'icon-image': 'od-treticle', 'icon-allow-overlap': true, 'icon-ignore-placement': true, 'icon-pitch-alignment': 'viewport', 'icon-rotation-alignment': 'viewport' },
      paint: { 'icon-opacity': 1 } });
    // the pulse: one thin ring spreading from the node at the click (map/node-click.ts drives its radius)
    m.addLayer({ id: 'fx:story-tclick-ring', type: 'circle', source: key, filter: ['==', ['get', 'kind'], 'tclick'],
      paint: { 'circle-radius': 11, 'circle-opacity': 0, 'circle-stroke-color': '#fff8ec', 'circle-stroke-width': 1.5, 'circle-stroke-opacity': 0, 'circle-pitch-alignment': 'viewport' } });
    m.addLayer({ id: 'fx:story-tclick', type: 'circle', source: key, filter: ['==', ['get', 'kind'], 'tclick'],
      paint: { 'circle-radius': 6, 'circle-color': '#fff8ec', 'circle-stroke-color': '#101318', 'circle-stroke-width': 1.5, 'circle-translate': [10, 12], 'circle-pitch-alignment': 'viewport' } });
    // the readout pill beside the node, on the side away from the frame's edge (core/story-fx.ts `side`)
    m.addLayer({ id: 'fx:story-tpill', type: 'symbol', source: key, filter: ['==', ['get', 'kind'], 'tpill'],
      layout: { 'icon-image': ['get', 'img'], 'icon-anchor': ['match', ['get', 'side'], 'left', 'bottom-right', 'bottom-left'], 'icon-offset': ['literal', [0, 0]],
        'icon-allow-overlap': true, 'icon-ignore-placement': true, 'icon-pitch-alignment': 'viewport', 'icon-rotation-alignment': 'viewport' },
      paint: { 'icon-opacity': 1 } });
  }
  tuckNodeSigns(m);
  const pulse = fxOf(theme).pulse;
  if (pulse.enabled && !m.getLayer('fx:story-pulse')) {
    const name = `od-pulse-${theme.id}-${pulse.period}-${pulse.width}-${pulse.count}-${pulse.color}`;
    if (!m.hasImage(name)) m.addImage(name, pulseImage(pulse.color || accent, pulse), { pixelRatio: 2 });
    m.addLayer({ id: 'fx:story-pulse', type: 'symbol', source: key, filter: ['==', ['get', 'kind'], 'focus'],
      layout: { 'icon-image': name, 'icon-size': pulse.scale, 'icon-allow-overlap': true, 'icon-ignore-placement': true, 'icon-pitch-alignment': 'map' } }, 'fx:story-ring');
  } else if (!pulse.enabled && m.getLayer('fx:story-pulse')) m.removeLayer('fx:story-pulse');
}

function pulseImage(colour: string, p: PulseLook, size = 160) {
  // Reduced motion: the rings are drawn once, still (no new frame after the first).
  const still = prefersReducedMotion();
  let drawn = false;
  return canvasImage(size, (ctx) => {
    if (still && drawn) return false;
    drawn = true;
    const t = still ? p.period * 0.35 : animSeconds(), r = size / 2;
    ctx.clearRect(0, 0, size, size);
    ctx.strokeStyle = colour; ctx.lineWidth = p.width * 2;
    for (let i = 0; i < p.count; i++) {
      const ring = ringAt(t, i, p.count, p.period);
      ctx.globalAlpha = ring.alpha;
      ctx.beginPath(); ctx.arc(r, r, (r - p.width * 2) * ring.r, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.globalAlpha = 1;
    return true;
  });
}

/** A Van Gogh star's swirl, two rings of short curved strokes (yellow-white, the color set by the layer as an SDF would
 *  not take a stroke's own tone: drawn white, tinted by the icon's opacity only). 128 x 128 at pixel ratio 2. */
function swirlImage(): ImageData {
  const c = document.createElement('canvas'); c.width = 128; c.height = 128;
  const g = c.getContext('2d')!;
  g.lineCap = 'round';
  for (const [r, n, w, a] of [[30, 9, 4, 0.75], [48, 13, 3.2, 0.5], [60, 17, 2.4, 0.3]] as const) {
    g.strokeStyle = `rgba(253, 237, 211, ${a})`; g.lineWidth = w;
    for (let k = 0; k < n; k++) {
      const t0 = (k / n) * 2 * Math.PI + (r % 7) * 0.1, t1 = t0 + (2 * Math.PI / n) * 0.55;
      g.beginPath(); g.arc(64, 64, r, t0, t1); g.stroke();
    }
  }
  return g.getImageData(0, 0, 128, 128);
}
