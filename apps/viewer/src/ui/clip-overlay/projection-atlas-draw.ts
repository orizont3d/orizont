// The atlas labels on the projection morph. The key circles' names in small italic on their lines, the oceans' names,
// and on the flat maps the graticule's ticks outside the outline (core/atlas-labels.ts has the data and the collision
// rule). Every label is anchored at geographic points that go through the morph's own placing (`pos`: project or the
// globe's view, on each map's own screen) and the same linear blend as the lines, so a label moves with the map. What
// stands where is decided on the STILLS, not on the frame in between: on each of the two maps of a change a label has
// a share (0 or 1 by the collision rule; on a globe also less toward the limb, nothing on the far side), and on the
// way it is drawn at the blend of the two shares. So nothing pops in or out during a change, and the same second
// gives the same frame. The ticks stand only on the named flat maps (not in the burst, not on a globe).
import { atlasItems, standing, type AtlasItem, type Box } from '../../core/atlas-labels';
import { isGlobe, PERIOD_Y, type Projection } from '@orizont3d/core/projection-morph';
import type { Format } from '../../core/series-cards';
import { safeInsets } from '../../core/series-cards';
import type { Ctx } from './step-at-time';

export type AtlasPoint = { x: number; y: number; far: boolean };
export interface AtlasEnv {
  w: number; h: number; format: Format; lang: 'en' | 'ro'; unit: number;
  a: Projection; b: Projection; /** The blend, eased (0 = a, 1 = b). */ k: number; alpha: number;
  /** The flat maps' box and the globe's disc on the frame. */
  box: Box; globe: { cx: number; cy: number; r: number; view: readonly (number | undefined)[] };
  /** The points of a label on the still of one map, frame px (the morph's own placing). */
  pos: (p: Projection, key: string, pts: readonly (readonly [number, number])[]) => AtlasPoint[];
  /** Whether the ticks stand on this map (a named stop of the morph). */
  ticked: (p: Projection) => boolean;
  /** Boxes no label may touch (the names row). */
  obstacles: readonly Box[];
  /** The CSS families: the small capitals of the ticks, the italic of the names. */
  fonts: { sc: string; italic: string };
  ink: string; oceanInk: string; halo: string;
}

/** The sizes, px at the 1080 reference (none under 14): a circle's name, an ocean's, a tick's figure. */
export const ATLAS_SIZE = { circle: 15, ocean: 18, tick: 15 } as const;
const smooth = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };
const sizeOf = (it: AtlasItem, unit: number) => Math.round(ATLAS_SIZE[it.kind] * unit);
const fontOf = (it: AtlasItem, e: AtlasEnv) => (it.kind === 'tick' ? `600 ${sizeOf(it, e.unit)}px ${e.fonts.sc}` : `italic 600 ${sizeOf(it, e.unit)}px ${e.fonts.italic}`);

/** Where a label stands for its points: the box a reader sees (of a turned name, the box round it), and what the
 *  drawing needs. A circle's name sits on its line, along it; an ocean's on its point; a tick outside the outline. */
export interface AtlasGeo { box: Box; x: number; y: number; angle: number }
export function atlasGeo(it: AtlasItem, P: readonly AtlasPoint[], tw: number, unit: number): AtlasGeo {
  const size = sizeOf(it, unit);
  if (it.kind === 'circle') {
    const [l, m, r] = P;
    let angle = Math.hypot(r.x - l.x, r.y - l.y) > 1e-6 ? Math.atan2(r.y - l.y, r.x - l.x) : 0;
    if (angle > Math.PI / 2) angle -= Math.PI; else if (angle <= -Math.PI / 2) angle += Math.PI; // never upside down
    const lift = 0.3 * size, c = Math.abs(Math.cos(angle)), s = Math.abs(Math.sin(angle)), up = lift + size / 2;
    const cx = m.x + Math.sin(angle) * up, cy = m.y - Math.cos(angle) * up, hw = (c * tw + s * size) / 2, hh = (s * tw + c * size) / 2;
    return { box: { x: cx - hw, y: cy - hh, w: 2 * hw, h: 2 * hh }, x: m.x, y: m.y, angle };
  }
  const p = P[0];
  if (it.kind === 'ocean') return { box: { x: p.x - tw / 2, y: p.y - size / 2, w: tw, h: size }, x: p.x, y: p.y, angle: 0 };
  const gap = 9 * unit;
  if (it.side === 'bottom') return { box: { x: p.x - tw / 2, y: p.y + gap, w: tw, h: size }, x: p.x, y: p.y, angle: 0 };
  return { box: { x: it.side === 'left' ? p.x - gap - tw : p.x + gap, y: p.y - size / 2, w: tw, h: size }, x: p.x, y: p.y, angle: 0 };
}

/** Every label's width in its font, measured on each frame the same way (no state kept between frames). */
function widthsOf(g: Ctx, items: readonly AtlasItem[], e: AtlasEnv): number[] {
  return items.map((it) => { g.font = fontOf(it, e); return g.measureText(it.text).width; });
}

const SHARES = new Map<string, Float32Array>();
/** Each label's share on the still of one map: 1 where it stands (core/atlas-labels.ts `standing`: inside the safe
 *  frame, clear of the obstacles and of the labels before it), 0 where it does not; on a globe, the near side only, the
 *  whole name inside the disc, and less of it toward the limb. */
export function atlasShares(e: AtlasEnv, p: Projection, widths: readonly number[]): Float32Array {
  const globe = isGlobe(p), ticks = e.ticked(p) && !globe && !PERIOD_Y[p], items = atlasItems(e.lang);
  const key = [p, e.lang, e.format, e.w, e.h, e.unit, e.box.x, e.box.y, e.box.w, e.box.h, ticks, e.fonts.sc, e.fonts.italic, widths.join(','), e.obstacles.map((o) => `${o.x},${o.y},${o.w},${o.h}`).join(';'), globe ? [e.globe.cx, e.globe.cy, e.globe.r, ...e.globe.view].join(',') : ''].join('|');
  let out = SHARES.get(key);
  if (out) return out;
  const s = safeInsets(e.format), x0 = s.left * e.w, x1 = (1 - s.right) * e.w, y0 = s.top * e.h, y1 = (1 - s.bottom) * e.h, pad = 3 * e.unit;
  const limb: number[] = [];
  const boxes = items.map((it, i) => {
    limb[i] = 1;
    if (it.kind === 'tick' && !ticks) return { box: null, group: it.group, needs: it.needs };
    const P = e.pos(p, it.id, it.pts), geo = atlasGeo(it, P, widths[i], e.unit), b = geo.box;
    let ok = P.every((q) => Number.isFinite(q.x) && Number.isFinite(q.y)) && b.x >= x0 && b.x + b.w <= x1 && b.y >= y0 && b.y + b.h <= y1;
    if (ok && globe) {
      const d = (x: number, y: number) => Math.hypot(x - e.globe.cx, y - e.globe.cy);
      ok = !P.some((q) => q.far) && Math.max(d(b.x, b.y), d(b.x + b.w, b.y), d(b.x, b.y + b.h), d(b.x + b.w, b.y + b.h)) <= e.globe.r - 2 * e.unit;
      limb[i] = smooth((0.97 - d(geo.x, geo.y) / e.globe.r) / 0.08);
    }
    return { box: ok ? b : null, group: it.group, needs: it.needs };
  });
  const stands = standing(boxes, e.obstacles, pad);
  out = Float32Array.from(stands.map((v, i) => (v ? limb[i] : 0)));
  if (SHARES.size > 400) SHARES.clear();
  SHARES.set(key, out);
  return out;
}

/** Draws the labels of the frame between map `a` and map `b`. */
export function drawAtlasLabels(g: Ctx, e: AtlasEnv) {
  const items = atlasItems(e.lang), widths = widthsOf(g, items, e), wa = atlasShares(e, e.a, widths), wb = e.a === e.b ? wa : atlasShares(e, e.b, widths), k = e.a === e.b ? 0 : e.k;
  g.save();
  g.lineJoin = 'round'; g.lineCap = 'butt'; g.setLineDash?.([]);
  items.forEach((it, i) => {
    // (a tick's figure is gone by half-way: toward a map without ticks its place on the outline is no longer one)
    const share = wa[i] * (1 - k) + wb[i] * k, al = (it.kind === 'tick' ? smooth((share - 0.5) / 0.5) : share) * e.alpha;
    if (al < 0.01) return;
    const A = e.pos(e.a, it.id, it.pts), B = k > 0 ? e.pos(e.b, it.id, it.pts) : A;
    const P = A.map((q, j) => ({ x: q.x * (1 - k) + B[j].x * k, y: q.y * (1 - k) + B[j].y * k, far: false }));
    const geo = atlasGeo(it, P, widths[i], e.unit), size = sizeOf(it, e.unit);
    g.font = fontOf(it, e);
    if (it.kind === 'tick') {
      // the tick itself, a short stroke out of the outline, then its figure
      const dx = it.side === 'left' ? -1 : it.side === 'right' ? 1 : 0, dy = it.side === 'bottom' ? 1 : 0;
      g.globalAlpha = al * 0.75; g.strokeStyle = e.ink; g.lineWidth = Math.max(1, e.unit);
      g.beginPath(); g.moveTo(geo.x + dx * 1.5 * e.unit, geo.y + dy * 1.5 * e.unit); g.lineTo(geo.x + dx * 6 * e.unit, geo.y + dy * 6 * e.unit); g.stroke();
      g.globalAlpha = al; g.fillStyle = e.ink; g.textAlign = 'left'; g.textBaseline = 'middle';
      g.fillText(it.text, geo.box.x, geo.box.y + size / 2);
      return;
    }
    g.save();
    g.translate(geo.x, geo.y);
    if (geo.angle) g.rotate(geo.angle);
    g.textAlign = 'center';
    const y = it.kind === 'circle' ? -0.5 * size : 0;
    g.textBaseline = it.kind === 'circle' ? 'alphabetic' : 'middle';
    // a thin halo in the water's tone, so the graticule does not run through the letters
    g.globalAlpha = al * 0.6; g.strokeStyle = e.halo; g.lineWidth = 3 * e.unit; g.strokeText(it.text, 0, y);
    g.globalAlpha = al; g.fillStyle = it.kind === 'ocean' ? e.oceanInk : e.ink; g.fillText(it.text, 0, y);
    g.restore();
  });
  g.restore();
}
