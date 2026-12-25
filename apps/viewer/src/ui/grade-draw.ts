// The grade drawn into an export frame: exposure (a brightness filter or an additive / multiplicative pass), warmth
// (a soft overlay), vignette (a radial gradient) and grain (a small seeded noise tile, scaled up). Canvas 2D.
import { gradeLutFilter, grainNoise, vignetteStops, warmthOverlay, type GradeLook } from '../core/grade';

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
const TILE = 256;

export function drawGrade(g: Ctx, w: number, h: number, look: GradeLook, frame: number, grainTile: OffscreenCanvas) {
  g.save();
  // The look's colour grade, the same recipe as on the map (the frame redrawn onto itself through it).
  const lut = 'filter' in g ? gradeLutFilter(look) : '';
  if (lut) {
    g.filter = lut;
    g.drawImage(g.canvas as CanvasImageSource, 0, 0, w, h);
    g.filter = 'none';
  }
  if (look.exposure !== 1) {
    // Exposure: multiply towards black below 1, screen towards white above 1.
    if (look.exposure < 1) { g.globalCompositeOperation = 'multiply'; const v = Math.round(255 * look.exposure); g.fillStyle = `rgb(${v},${v},${v})`; }
    else { g.globalCompositeOperation = 'screen'; const v = Math.round(255 * Math.min(1, look.exposure - 1)); g.fillStyle = `rgb(${v},${v},${v})`; }
    g.fillRect(0, 0, w, h);
  }
  const warm = warmthOverlay(look.warmth);
  if (warm) { g.globalCompositeOperation = 'soft-light'; g.globalAlpha = warm.alpha * 2; g.fillStyle = warm.colour; g.fillRect(0, 0, w, h); g.globalAlpha = 1; }
  // The two stops of core/grade.ts, the same as the live map's layer.
  const vig = vignetteStops(look);
  if (vig) {
    g.globalCompositeOperation = 'multiply';
    const r = Math.hypot(w, h) / 2;
    const grad = g.createRadialGradient(w / 2, h / 2, r * vig.inner, w / 2, h / 2, r);
    grad.addColorStop(0, 'rgb(255,255,255)');
    grad.addColorStop(1, `rgb(${vig.edge},${vig.edge},${vig.edge})`);
    g.fillStyle = grad; g.fillRect(0, 0, w, h);
  }
  if (look.grain > 0) {
    const t = grainTile.getContext('2d')!;
    const img = t.createImageData(TILE, TILE);
    for (let i = 0; i < TILE * TILE; i++) { const n = Math.round(grainNoise(i, frame) * 255); img.data[i * 4] = n; img.data[i * 4 + 1] = n; img.data[i * 4 + 2] = n; img.data[i * 4 + 3] = 255; }
    t.putImageData(img, 0, 0);
    g.globalCompositeOperation = 'overlay';
    g.globalAlpha = Math.min(1, look.grain);
    const pattern = g.createPattern(grainTile, 'repeat');
    if (pattern) { g.fillStyle = pattern; g.fillRect(0, 0, w, h); }
  }
  g.restore();
}

export const grainCanvas = () => new OffscreenCanvas(TILE, TILE);

/** Duotone into an export frame: each pixel's brightness along the two colours, the same as the live filter. */
export function drawDuotone(g: Ctx, w: number, h: number, colors: NonNullable<ReturnType<typeof import('../core/duotone').duotoneColors>>, strength: number) {
  const img = g.getImageData(0, 0, w, h), d = img.data;
  const [c0, c1] = colors, k = Math.max(0, Math.min(1, strength));
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i] / 255, gg = d[i + 1] / 255, b = d[i + 2] / 255;
    const y = 0.2126 * r + 0.7152 * gg + 0.0722 * b;
    for (let ch = 0; ch < 3; ch++) { const v = c0[ch] + (c1[ch] - c0[ch]) * y, o = d[i + ch] / 255; d[i + ch] = Math.round((o + (v - o) * k) * 255); }
  }
  g.putImageData(img, 0, 0);
}
