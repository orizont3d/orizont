// Drawn paper painted on a frame: the sheet with its fibres over the whole frame, and on it the drawing
// (ui/drawn-reveal-gl.ts), moved by `artAt` so it follows the map. Canvas 2D, for the live overlay and the export.
import type { DrawnLook } from '../core/drawn-reveal';
import { raggedCircle, TEAR, tearOutline } from '../core/torn-paper';

/** The wash wave's layer (the drawing clipped to the lagging front, soft towards it), one canvas kept per size. */
let washLayer: HTMLCanvasElement | null = null;
const layerFor = (w: number, h: number) => { if (typeof document === 'undefined') return null; if (!washLayer || washLayer.width !== Math.round(w) || washLayer.height !== Math.round(h)) { washLayer = document.createElement('canvas'); washLayer.width = Math.round(w); washLayer.height = Math.round(h); } return washLayer; };
const mix = (a: [number, number, number], b: [number, number, number], k: number) => `rgb(${Math.round(a[0] + (b[0] - a[0]) * k)},${Math.round(a[1] + (b[1] - a[1]) * k)},${Math.round(a[2] + (b[2] - a[2]) * k)})`;

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

/** The sheet window on the frame, in pixels, and how much of the paper inside it has lifted (0-1); with
 *  `inner` (a kept drawing), the inside shows bare paper and that drawing instead, this look's drawing outside. */
export interface DrawnWindow { x: number; y: number; r: number; reveal: number; inner?: CanvasImageSource | null; innerAt?: DOMMatrix | null; innerSize?: [number, number]; /** 14:29: the film grain's frame (12 a second on the clip's clock; 0 under reduced motion). */ grainT?: number }
/** The drawing before this look, erased from (x, y) outward: drawn outside the circle of radius r alone; with `frame`
 *  (the whole frame before this look), that frame is torn open instead, `open` 0..1, the rip from (x, y). */
export interface DrawnWipe { x: number; y: number; r: number; prev?: CanvasImageSource | null; prevAt?: DOMMatrix | null; prevSize?: [number, number]; frame?: CanvasImageSource | null; open?: number; /** 13:46: the look's drawing with its lines alone (no wash), shown behind the edge; the wash's front 0..1 (washProgress). */ ink?: CanvasImageSource | null; wash?: number }
/** The paper's lifted disc, (x, y) and its radius (px): inside it the sheet under the map shows through. */
export interface DrawnFront { x: number; y: number; r: number }

/** 13:46 / 14:09: the cut's edge in 2D, the same for the tear and the portal (core/lens.ts's look,
 *  without a GL context): the inner shadow the top sheet casts on the sheet beneath towards the bottom-right; with
 *  `burn` a charred band on the cut; the paper's thickness as a 4 px band outside, pale where lit from the top-left,
 *  ink where shaded; a soft cream glow outside; the fine ink line on the cut. Nothing orange. */
/** The film grain (14:29, the portal's): a seeded noise tile, drawn over the hole and moved 12 times a second. */
let grainTileC: HTMLCanvasElement | null = null;
function grainTile(size = 128, seed = 7): HTMLCanvasElement | null {
  if (grainTileC) return grainTileC;
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas'); c.width = size; c.height = size; const cg = c.getContext('2d'); if (!cg) return null;
  const id = cg.createImageData(size, size); let s = seed * 9301 + 49297;
  for (let i = 0; i < id.data.length; i += 4) { s = (s * 9301 + 49297) % 233280; const v = 96 + Math.floor((s / 233280) * 64); id.data[i] = v; id.data[i + 1] = v; id.data[i + 2] = v; id.data[i + 3] = 255; }
  cg.putImageData(id, 0, 0); grainTileC = c; return c;
}
export function drawGrain(g: Ctx, x: number, y: number, r: number, frame: number, alpha = 0.14) {
  const t = grainTile(); if (!t) return;
  const ox = ((frame * 37) % t.width), oy = ((frame * 53) % t.height);
  g.save(); g.globalCompositeOperation = 'overlay'; g.globalAlpha = alpha;
  for (let yy = y - r - oy; yy < y + r; yy += t.height) for (let xx = x - r - ox; xx < x + r; xx += t.width) g.drawImage(t, xx, yy);
  g.restore();
}

export function drawCutEdge(g: Ctx, outline: [number, number][], cx: number, cy: number, w: number, h: number, inkColor: string, sc: number, burn: boolean, fx: { glow?: boolean; fringe?: boolean } = {}) {
  if (!outline.length) return;
  const path = () => { g.beginPath(); g.moveTo(outline[0][0], outline[0][1]); for (const p of outline) g.lineTo(p[0], p[1]); g.closePath(); };
  const outside = () => { g.beginPath(); g.rect(0, 0, w, h); g.moveTo(outline[0][0], outline[0][1]); for (const p of outline) g.lineTo(p[0], p[1]); g.closePath(); g.clip('evenodd'); };
  const OFF = 4096;
  g.save(); path(); g.clip(); g.translate(-OFF, 0); g.shadowColor = 'rgba(40, 36, 30, 0.42)'; g.shadowBlur = 12 * sc; g.shadowOffsetX = OFF + 5 * sc; g.shadowOffsetY = 5 * sc;
  g.strokeStyle = 'rgba(0,0,0,1)'; g.lineWidth = 10 * sc; g.lineJoin = 'round'; path(); g.stroke(); g.restore();
  if (burn) {
    g.save(); g.lineJoin = 'round'; g.shadowColor = 'rgba(40, 20, 5, 0.55)'; g.shadowBlur = 10 * sc;
    g.strokeStyle = 'rgba(78, 44, 16, 0.75)'; g.lineWidth = 5 * sc; path(); g.stroke();
    g.shadowBlur = 0; g.strokeStyle = 'rgba(30, 16, 6, 0.8)'; g.lineWidth = 1.6 * sc; path(); g.stroke(); g.restore();
  }
  // The cream glow outside, ADDITIVE: light added to the paper over ~22 px, white-cream.
  g.save(); outside(); g.globalCompositeOperation = 'lighter'; g.translate(-OFF, 0); g.shadowColor = `rgba(255, 250, 235, ${fx.glow === false ? 0.45 : 0.8})`; g.shadowBlur = 22 * sc; g.shadowOffsetX = OFF; g.shadowOffsetY = 0;
  g.strokeStyle = 'rgba(255, 250, 235, 1)'; g.lineWidth = 10 * sc; g.lineJoin = 'round'; path(); g.stroke(); g.restore();
  // The chromatic fringe inside the cut: the edge drawn twice, 1.5 px apart, red and blue at a low opacity.
  if (fx.fringe) {
    g.save(); path(); g.clip(); g.lineWidth = 2.2 * sc; g.lineJoin = 'round';
    g.translate(1.5 * sc, 0); g.strokeStyle = 'rgba(255, 60, 60, 0.22)'; path(); g.stroke();
    g.translate(-3 * sc, 0); g.strokeStyle = 'rgba(60, 90, 255, 0.22)'; path(); g.stroke(); g.restore();
  }
  const ink: [number, number, number] = [74, 71, 64], pale: [number, number, number] = [237, 232, 216], lx = -Math.SQRT1_2, ly = -Math.SQRT1_2;
  g.save(); outside(); g.lineWidth = 4 * sc; g.lineCap = 'round';
  for (let i = 0; i < outline.length; i++) {
    const p = outline[i], q = outline[(i + 1) % outline.length], mx = (p[0] + q[0]) / 2 - cx, my = (p[1] + q[1]) / 2 - cy, l = Math.hypot(mx, my) || 1;
    const lit = 0.5 + 0.5 * ((mx / l) * lx + (my / l) * ly);
    g.strokeStyle = mix(ink, pale, lit); g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(q[0], q[1]); g.stroke();
  }
  g.restore();
  g.save(); g.globalAlpha = 0.9; g.strokeStyle = inkColor; g.lineWidth = 1.4 * sc; g.lineJoin = 'round'; path(); g.stroke(); g.restore();
}

export function drawDrawnPaper(g: Ctx, w: number, h: number, look: DrawnLook, paper: string, fibres: OffscreenCanvas, art?: CanvasImageSource | null, artAt?: DOMMatrix | null, artSize?: [number, number], win?: DrawnWindow | null, wipe?: DrawnWipe | null, front?: DrawnFront | null) {
  g.save();
  const place = (img: CanvasImageSource, at?: DOMMatrix | null, size?: [number, number]) => { g.save(); if (at) g.transform(at.a, at.b, at.c, at.d, at.e, at.f); g.drawImage(img, 0, 0, size?.[0] ?? w, size?.[1] ?? h); g.restore(); };
  const sheet = Math.max(0, Math.min(1, look.sheet));
  const coat = (alpha: number) => {
    if (alpha <= 0) return;
    // Behind the pen's front the paper lifts off the sheet under the map (a thin veil left), soft-edged.
    if (front && look.reveal > 0) {
      const inner = alpha * (1 - Math.min(1, look.reveal)), r1 = Math.max(0, front.r), r0 = Math.max(0, r1 - 90);
      const grad = () => { const gr = g.createRadialGradient(front.x, front.y, r0, front.x, front.y, r1 + 30); gr.addColorStop(0, `rgba(255,255,255,${inner / alpha})`); gr.addColorStop(1, 'rgba(255,255,255,1)'); return gr; };
      g.save(); g.globalAlpha = alpha; g.fillStyle = paper; g.fillRect(0, 0, w, h);
      if (look.fibres > 0) { const p = g.createPattern(fibres, 'repeat'); if (p) { g.globalAlpha = alpha * Math.min(1, look.fibres); g.fillStyle = p; g.fillRect(0, 0, w, h); } }
      // The lift: the coat just painted thinned inside the disc (destination-in by the gradient's alpha).
      g.globalCompositeOperation = 'destination-in'; g.globalAlpha = 1; g.fillStyle = grad(); g.fillRect(0, 0, w, h);
      g.restore();
      return;
    }
    g.globalAlpha = alpha; g.fillStyle = paper; g.fillRect(0, 0, w, h);
    if (look.fibres > 0) { const p = g.createPattern(fibres, 'repeat'); if (p) { g.globalAlpha = alpha * Math.min(1, look.fibres); g.fillStyle = p; g.fillRect(0, 0, w, h); } }
  };
  // The window's edge: the fine ink line always; 'warm' adds a warm light outside and a lens shadow inside,
  // 'ink' a halo of ink outside; 'none' the line alone (v4).
  const halo = (r: number, circle: () => void) => {
    const x = win!.x, y = win!.y;
    if (look.windowHalo === 'warm') {
      const out = g.createRadialGradient(x, y, r, x, y, r + 46); out.addColorStop(0, 'rgba(255, 232, 170, 0.55)'); out.addColorStop(1, 'rgba(255, 232, 170, 0)');
      g.save(); g.beginPath(); g.rect(0, 0, w, h); g.arc(x, y, r, 0, Math.PI * 2); g.clip('evenodd'); g.globalAlpha = sheet; g.fillStyle = out; g.fillRect(x - r - 50, y - r - 50, 2 * r + 100, 2 * r + 100); g.restore();
      const inn = g.createRadialGradient(x, y, Math.max(0, r - 34), x, y, r); inn.addColorStop(0, 'rgba(40, 30, 16, 0)'); inn.addColorStop(1, 'rgba(40, 30, 16, 0.38)');
      g.save(); circle(); g.clip(); g.globalAlpha = sheet; g.fillStyle = inn; g.fillRect(x - r, y - r, 2 * r, 2 * r); g.restore();
    } else if (look.windowHalo === 'ink') {
      const out = g.createRadialGradient(x, y, r, x, y, r + 30); out.addColorStop(0, 'rgba(74, 71, 64, 0.42)'); out.addColorStop(1, 'rgba(74, 71, 64, 0)');
      g.save(); g.beginPath(); g.rect(0, 0, w, h); g.arc(x, y, r, 0, Math.PI * 2); g.clip('evenodd'); g.globalAlpha = sheet; g.fillStyle = out; g.fillRect(x - r - 34, y - r - 34, 2 * r + 68, 2 * r + 68); g.restore();
    }
    g.globalAlpha = 0.9 * sheet; g.strokeStyle = look.inkColor; g.lineWidth = 1.8; circle(); g.stroke();
  };
  if (win && look.window) {
    const r = Math.max(0, win.r);
    // 14:09: the portal's cut as a ragged outline in 2D (no GL lens): the hole through today's sheet.
    const cut = look.windowLens ? raggedCircle(win.x, win.y, r, 7) : null;
    const circle = () => { g.beginPath(); if (cut && cut.length) { g.moveTo(cut[0][0], cut[0][1]); for (const p of cut) g.lineTo(p[0], p[1]); g.closePath(); } else g.arc(win.x, win.y, r, 0, Math.PI * 2); };
    const outsideCircle = () => { g.beginPath(); g.rect(0, 0, w, h); if (cut && cut.length) { g.moveTo(cut[0][0], cut[0][1]); for (const p of cut) g.lineTo(p[0], p[1]); g.closePath(); } else g.arc(win.x, win.y, r, 0, Math.PI * 2); g.clip('evenodd'); };
    const edge = () => { if (cut) drawCutEdge(g, cut, win.x, win.y, w, h, look.inkColor, Math.max(1, w / 1920), false, { glow: true, fringe: true }); else halo(r, circle); };
    // Outside the circle the full sheet.
    g.save(); outsideCircle(); coat(sheet); g.restore();
    if (win.inner) {
      // Inside: bare paper and the kept drawing; this look's drawing outside; the cut's edge.
      g.save(); circle(); g.clip(); coat(sheet); g.globalAlpha = 1; place(win.inner, win.innerAt, win.innerSize); if (cut) drawGrain(g, win.x, win.y, r, win.grainT ?? 0); g.restore();
      edge();
      outsideCircle();
    } else {
      // Inside: the sheet lifted by `reveal` (the map shows through: the scanned sheet of 1955); the edge; this look's
      // drawing outside alone (today drawn round the window on the old sheet).
      g.save(); circle(); g.clip(); coat(sheet * (1 - Math.max(0, Math.min(1, win.reveal)))); g.restore();
      edge();
      outsideCircle();
    }
  } else coat(sheet);
  g.globalAlpha = 1;
  // The drawing before this look, outside the wipe's growing circle (bare paper already inside it).
  if (wipe && !wipe.frame && wipe.prev) {
    g.save(); g.beginPath(); g.rect(0, 0, w, h); g.arc(wipe.x, wipe.y, Math.max(0, wipe.r), 0, Math.PI * 2); g.clip('evenodd'); place(wipe.prev, wipe.prevAt, wipe.prevSize); g.restore();
    // The next map starts drawing inside the circle as it opens, not after it reaches the edges.
    g.beginPath(); g.arc(wipe.x, wipe.y, Math.max(0, wipe.r), 0, Math.PI * 2); g.clip();
  }
  // 13:46: behind a tear's edge the lines alone stand (wipe.ink); the colour follows as a wave below.
  const base = wipe?.frame && wipe.ink ? wipe.ink : art;
  if (base) { if (artAt) g.transform(artAt.a, artAt.b, artAt.c, artAt.d, artAt.e, artAt.f); g.drawImage(base, 0, 0, artSize?.[0] ?? w, artSize?.[1] ?? h); }
  g.restore();
  // The frame before this look, torn open from the start point over the new one; shut (open 0) it
  // covers everything, as before the rip. 13:21: drawn directly, clipped outside the tear's outline (a canvas pattern
  // of an OffscreenCanvas is null in Firefox). 13:46: the edge as the portal's, and the colour as a wave.
  if (wipe?.frame) {
    const tl = { ...TEAR, widest: 1.35, cx: wipe.x / w, cy: wipe.y / h, rough: look.tearRough, seed: 7, shadow: 0.7, fibres: 0 }, op = Math.max(0, Math.min(1, wipe.open ?? 0));
    const outline = tearOutline(tl, op, w, h), sc = Math.max(1, w / 1920);
    const path = (pts: [number, number][]) => { g.beginPath(); if (pts.length) { g.moveTo(pts[0][0], pts[0][1]); for (const p of pts) g.lineTo(p[0], p[1]); g.closePath(); } };
    const outside = (pts: [number, number][]) => { g.beginPath(); g.rect(0, 0, w, h); if (pts.length) { g.moveTo(pts[0][0], pts[0][1]); for (const p of pts) g.lineTo(p[0], p[1]); g.closePath(); } g.clip('evenodd'); };
    // The wash wave: the finished drawing inside the lagging front (the same outline, smaller), soft towards it.
    if (wipe.ink && art && (wipe.wash ?? 0) > 0) {
      const wo = Math.max(0, Math.min(1, wipe.wash ?? 0)), front = tearOutline(tl, wo, w, h), R = (Math.hypot(w, h) / 2) * tl.widest * wo;
      const layer = layerFor(w, h), lg = layer?.getContext('2d') ?? null;
      if (layer && lg) {
        lg.setTransform(1, 0, 0, 1, 0, 0); lg.clearRect(0, 0, layer.width, layer.height); lg.save();
        lg.beginPath(); if (front.length) { lg.moveTo(front[0][0], front[0][1]); for (const p of front) lg.lineTo(p[0], p[1]); lg.closePath(); } lg.clip();
        if (artAt) lg.transform(artAt.a, artAt.b, artAt.c, artAt.d, artAt.e, artAt.f); lg.drawImage(art, 0, 0, artSize?.[0] ?? w, artSize?.[1] ?? h); lg.restore();
        const gr = lg.createRadialGradient(wipe.x, wipe.y, Math.max(0, R * 0.72), wipe.x, wipe.y, Math.max(1, R * 1.02)); gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
        lg.save(); lg.globalCompositeOperation = 'destination-in'; lg.fillStyle = gr; lg.fillRect(0, 0, layer.width, layer.height); lg.restore();
        g.drawImage(layer, 0, 0, w, h);
      } else { g.save(); path(front); g.clip(); if (artAt) g.transform(artAt.a, artAt.b, artAt.c, artAt.d, artAt.e, artAt.f); g.drawImage(art, 0, 0, artSize?.[0] ?? w, artSize?.[1] ?? h); g.restore(); }
    }
    g.save(); outside(outline); g.drawImage(wipe.frame, 0, 0, w, h); g.restore();
    if (!outline.length) return;
    if (look.tearEdge === 'burn') {
      // The burnt band alone, kept as a switch.
      g.save(); g.lineJoin = 'round';
      g.shadowColor = 'rgba(40, 20, 5, 0.6)'; g.shadowBlur = 14 * sc;
      g.strokeStyle = 'rgba(78, 44, 16, 0.75)'; g.lineWidth = 7 * sc; path(outline); g.stroke();
      g.shadowBlur = 0; g.strokeStyle = 'rgba(30, 16, 6, 0.85)'; g.lineWidth = 2 * sc; path(outline); g.stroke();
      g.strokeStyle = 'rgba(250, 240, 220, 0.8)'; g.lineWidth = 1.2 * sc; g.setLineDash([3 * sc, 5 * sc]); path(outline); g.stroke();
      g.restore();
      return;
    }
    // 14:09: burnt paper AND the portal's irregular edge: the cut edge with its charred band.
    drawCutEdge(g, outline, wipe.x, wipe.y, w, h, look.inkColor, sc, look.tearEdge !== 'portal');
  }
}
