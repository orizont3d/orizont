// Draws a cluster ring the first time the map asks for it by name (core/donut.ts): the kinds as arcs around a disc
// in the theme's background, so the count (a map label) stays readable on any basemap.
import type { Map as MLMap } from 'maplibre-gl';
import { donutArcs, parseDonut } from '../core/donut';
import { HATCH_PREFIX } from '../core/epoch-new';
import { screentone, TONE_PIXEL_RATIO } from '../core/screentone';
import { ICON_PX, isIconId } from './icons';
import { accessMark, MARK_PIXEL_RATIO } from '../core/access-look';
import { pavTile, PAV_PIXEL_RATIO } from '../core/pavaj-look';

const SIZE = 64; // px at pixelRatio 2 = 32 css px; the layer scales it by the cluster's size

export function drawDonut(id: string): ImageData | null {
  const d = parseDonut(id);
  if (!d) return null;
  const c = document.createElement('canvas'); c.width = SIZE; c.height = SIZE;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  const r = SIZE / 2, ring = SIZE * 0.14;
  ctx.beginPath(); ctx.arc(r, r, r - 1, 0, 2 * Math.PI); ctx.fillStyle = d.bg; ctx.globalAlpha = 0.92; ctx.fill(); ctx.globalAlpha = 1;
  ctx.lineWidth = ring;
  for (const a of donutArcs(d)) {
    ctx.beginPath(); ctx.arc(r, r, r - 1 - ring / 2, a.from, a.to); ctx.strokeStyle = a.color; ctx.stroke();
  }
  return ctx.getImageData(0, 0, SIZE, SIZE);
}

/** A hatch tile, diagonal lines in a colour ('rrggbb'), seamless when repeated. */
export function drawHatch(hex: string): ImageData | null {
  if (!/^[0-9a-fA-F]{6}$/.test(hex)) return null;
  const s = 16, c = document.createElement('canvas'); c.width = s; c.height = s;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  ctx.strokeStyle = `#${hex}`; ctx.lineWidth = 2.2; ctx.lineCap = 'square';
  for (const o of [-s, 0, s]) { ctx.beginPath(); ctx.moveTo(o, s); ctx.lineTo(o + s, 0); ctx.stroke(); }
  return ctx.getImageData(0, 0, s, s);
}

/** The images the basemap's own style names but its sprite does not have. OpenFreeMap's `dark` style asks for
 *  `circle-11` (the town and city dots under zoom 9) and `wood-pattern` (the woods' fill), both absent from its `ofm`
 *  sprite, so MapLibre warned for each and drew nothing there. They get a transparent 1 px image: still nothing drawn
 *  (the look as it was), no warning. Only these names: any other missing image still warns. */
export const SPRITE_GAPS: ReadonlySet<string> = new Set(['circle-11', 'wood-pattern']);
const EMPTY = { width: 1, height: 1, data: new Uint8Array(4) };

/** Answers the map's requests for ring images; images are dropped with each style, so this stays on for the map's life.
 *  Through MapLibre's missing-image resolver (adding an image from the old `styleimagemissing` event now warns in the
 *  console); the event stays as the fallback for a MapLibre without the resolver. */
export function serveDonuts(m: MLMap): void {
  const serve = (id: string) => {
    if (m.hasImage(id)) return;
    if (SPRITE_GAPS.has(id)) { m.addImage(id, EMPTY); return; }
    // An icon still loading gets a transparent placeholder of its size at once (addLandmarkIcons replaces it).
    if (isIconId(id)) { m.addImage(id, { width: ICON_PX, height: ICON_PX, data: new Uint8Array(ICON_PX * ICON_PX * 4) }, { pixelRatio: 2 }); return; }
    const tone = screentone(id);
    if (tone) { m.addImage(id, tone, { pixelRatio: TONE_PIXEL_RATIO }); return; }
    const mark = accessMark(id);   // The access marks (core/access-look.ts), 'acc:<shape>:<fill>:<halo>'
    if (mark) { m.addImage(id, mark, { pixelRatio: MARK_PIXEL_RATIO }); return; }
    const pav = pavTile(id);   // The paving textures (core/pavaj-look.ts), 'pav:<kind>:<rrggbb>'
    if (pav) { m.addImage(id, pav, { pixelRatio: PAV_PIXEL_RATIO }); return; }
    const img = id.startsWith(HATCH_PREFIX) ? drawHatch(id.slice(HATCH_PREFIX.length)) : drawDonut(id);
    if (img) m.addImage(id, img, { pixelRatio: 2 });
  };
  const resolver = (m as unknown as { setMissingStyleImageResolver?: (r: (id: string) => void) => unknown }).setMissingStyleImageResolver;
  if (resolver) resolver.call(m, serve);
  else m.on('styleimagemissing', (e: { id: string }) => serve(e.id));
}
