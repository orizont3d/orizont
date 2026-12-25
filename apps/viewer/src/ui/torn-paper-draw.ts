// Torn paper painted on a frame: the sheet with its fibres over everything but the tear, a soft shadow cast by the
// paper's edge onto the city, and the torn rim's pale fibres. Canvas 2D, for the live overlay and the export frames
// alike.
import { tearOutline, type TearLook } from '../core/torn-paper';

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

/** A tile of paper fibres: short pale and dark strokes, seeded (the same on every run). */
export function fibreTile(size = 256, seed = 7): OffscreenCanvas {
  const c = new OffscreenCanvas(size, size);
  const g = c.getContext('2d')!;
  let s = seed * 9301 + 49297;
  const rnd = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
  for (let i = 0; i < 900; i++) {
    const x = rnd() * size, y = rnd() * size, a = rnd() * Math.PI, l = 3 + rnd() * 10;
    g.strokeStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.5)' : 'rgba(90,70,40,0.35)';
    g.lineWidth = 0.6;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
  }
  return c;
}

const trace = (g: Ctx, pts: [number, number][]) => { g.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]); g.closePath(); };

/** The sheet over a w x h frame, torn `open` (0..1) open; `paper` the sheet's colour. */
export function drawTear(g: Ctx, w: number, h: number, look: TearLook, open: number, paper: string | CanvasPattern, fibres: OffscreenCanvas) {
  const hole = tearOutline(look, open, w, h);
  const scale = Math.max(1, w / 1920);
  g.save();
  // The shadow the sheet casts on the city, inside the tear along its edge.
  if (hole.length && look.shadow > 0) {
    g.save();
    g.beginPath(); trace(g, hole); g.clip();
    g.shadowColor = `rgba(20, 12, 4, ${Math.min(1, look.shadow)})`;
    g.shadowBlur = 28 * scale; g.shadowOffsetY = 6 * scale;
    g.lineWidth = 30 * scale; g.strokeStyle = 'rgba(20, 12, 4, 0.01)';
    g.beginPath(); trace(g, hole); g.stroke();
    g.restore();
  }
  // The sheet: everything but the tear (even-odd), with its fibres.
  g.beginPath(); g.rect(0, 0, w, h); if (hole.length) trace(g, hole);
  g.fillStyle = paper; g.fill('evenodd');
  if (look.fibres > 0) {
    const p = g.createPattern(fibres, 'repeat');
    if (p) { g.globalAlpha = Math.min(1, look.fibres); g.fillStyle = p; g.fill('evenodd'); g.globalAlpha = 1; }
  }
  // The torn rim: paler fibres where the paper split, a thin darker line within.
  if (hole.length) {
    g.lineJoin = 'round';
    g.strokeStyle = 'rgba(255, 252, 244, 0.95)'; g.lineWidth = 5 * scale;
    g.beginPath(); trace(g, hole); g.stroke();
    g.strokeStyle = 'rgba(120, 95, 60, 0.45)'; g.lineWidth = 1.2 * scale;
    g.beginPath(); trace(g, hole); g.stroke();
  }
  g.restore();
}
