// The real sky over Cluj at 8 p.m. as an image seen from above (pipeline/sources/sky_chart_25.py), laid on
// the map as a square around the city on the steps that ask for it (`fx.skyImage`), under the pixel-block
// passage, so the blocks settle out of it into the city.
import type { Map as MLMap } from 'maplibre-gl';
import { styleUsable } from './day-layers';
import { dataUrl } from '@orizont3d/data/data';

export interface SkyImageLook { file: string; center?: [number, number]; halfKm?: number; opacity?: number;
  /** The image covers the frame (no distortion), shown only between these seconds of the step */
  cover?: number; show?: [number, number] }
let look: SkyImageLook | null = null;
export const setSkyImageLook = (l: SkyImageLook | null) => { look = l; };
const SRC = 'sky-image', LAYER = 'fx:sky-image';
let srcUrl = '';
export const skyDbg = { vis: false, file: '', own: false, source: false, loaded: false };

/** The square's corners (top left, top right, bottom right, bottom left) around `center`, `halfKm` each way. */
export function skySquare(center: [number, number], halfKm: number): [[number, number], [number, number], [number, number], [number, number]] {
  const dx = halfKm / (111.32 * Math.cos((center[1] * Math.PI) / 180)), dy = halfKm / 110.54;
  const [x, y] = center;
  return [[x - dx, y + dy], [x + dx, y + dy], [x + dx, y - dy], [x - dx, y - dy]];
}

export function ensureSkyImage(m: MLMap) {
  // 'idle' may never come while Play repaints; try again shortly
  if (!styleUsable(m)) { window.setTimeout(() => ensureSkyImage(m), 100); return; }
  try {
    if (!look) { if (m.getLayer(LAYER)) m.setLayoutProperty(LAYER, 'visibility', 'none'); return; }
    const coordinates = look.cover ? coverRect(m, look.cover) : skySquare(look.center ?? [0, 0], look.halfKm ?? 10), url = dataUrl(look.file);
    if (m.getSource(SRC) && srcUrl !== url) { if (m.getLayer(LAYER)) m.removeLayer(LAYER); m.removeSource(SRC); }
    const src = m.getSource(SRC) as { setCoordinates?: (c: typeof coordinates) => void } | undefined;
    if (!src) { m.addSource(SRC, { type: 'image', url, coordinates }); srcUrl = url; }
    else src.setCoordinates?.(coordinates);
    // on top of the map (and of the wind), under the pixel-block passage only
    // under the story's own marks (the twinkle goes over it), over the base map
    // the painting (a cover image) over everything but the passage; the sky chart under the story's marks (its twinkle on top)
    const before = look.cover ? (m.getLayer('fx:distorted-pixels') ? 'fx:distorted-pixels' : undefined) : m.getLayer('fx:story-cworld') ? 'fx:story-cworld' : m.getLayer('fx:distorted-pixels') ? 'fx:distorted-pixels' : undefined;
    const vis = look.show ? 'none' : 'visible';   // a timed image waits for its window (skyImageAt)
    if (!m.getLayer(LAYER)) m.addLayer({ id: LAYER, type: 'raster', source: SRC, layout: { visibility: vis }, paint: { 'raster-opacity': look.opacity ?? 1, 'raster-fade-duration': 0, 'raster-resampling': 'linear' } }, before);
    else { m.setLayoutProperty(LAYER, 'visibility', vis); m.setPaintProperty(LAYER, 'raster-opacity', look.opacity ?? 1); m.moveLayer(LAYER, before); }
  } catch (e) { console.error('sky image: not added', e); }
}

/** The image's corners that COVER the map's frame at its aspect `aspect` (width / height), centered, no distortion. */
export function coverRect(m: MLMap, aspect: number): [[number, number], [number, number], [number, number], [number, number]] {
  const c = m.getCanvas(), W = c.clientWidth, H = c.clientHeight;
  const w = W / H > aspect ? W : H * aspect, h = w / aspect, x0 = (W - w) / 2, y0 = (H - h) / 2;
  const p = (x: number, y: number): [number, number] => { const l = m.unproject([x, y]); return [l.lng, l.lat]; };
  return [p(x0, y0), p(x0 + w, y0), p(x0 + w, y0 + h), p(x0, y0 + h)];
}
let shownKey = '';
/** Per frame (map/node-click.ts): a timed image is visible only inside its `show` window of the step (re-laid on the frame
 *  as it appears, the camera being still then); without motion it stays hidden (the map itself is the frame). */
export function skyImageAt(m: MLMap | undefined, u: number | null) {
  if (!m || !m.getLayer(LAYER)) return;
  const own = !!look && srcUrl === dataUrl(look.file);
  const on = own && (!look!.show || (u !== null && u >= look!.show[0] && u <= look!.show[1]));
  skyDbg.vis = on; skyDbg.file = look?.file ?? ''; skyDbg.own = own;
  { const src = m.getSource(SRC) as { loaded?: () => boolean } | undefined; skyDbg.source = !!src; skyDbg.loaded = !!src?.loaded?.(); }
  if (!own || !look!.show) { const v = on ? 'visible' : 'none'; if (m.getLayoutProperty(LAYER, 'visibility') !== v) m.setLayoutProperty(LAYER, 'visibility', v); return; }
  const vis = on ? 'visible' : 'none';
  if (m.getLayoutProperty(LAYER, 'visibility') !== vis) m.setLayoutProperty(LAYER, 'visibility', vis);
  // laid again only when the frame really changes (its size, or the camera by more than a hair), not on every drift
  const c0 = m.getCenter(), key = on ? `${m.getCanvas().clientWidth}x${m.getCanvas().clientHeight}@${c0.lng.toFixed(2)},${c0.lat.toFixed(2)},${m.getZoom().toFixed(2)}` : '';
  if (on && key !== shownKey && look!.cover) { shownKey = key; (m.getSource(SRC) as { setCoordinates?: (c: ReturnType<typeof coverRect>) => void } | undefined)?.setCoordinates?.(coverRect(m, look!.cover!)); }
}
