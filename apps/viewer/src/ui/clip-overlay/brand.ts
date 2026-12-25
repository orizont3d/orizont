// The MapTheClouds mark on the clip frames (moved out of clip-overlay.ts in the split).
import { BRAND_ALPHA, BRAND_ASPECT, BRAND_URL, type brandBox } from '../clip-layout';
import { heroInk } from '../hero-figure';

/** The mark in its two inks (public/brand/), loaded once; the export awaits it (loadBrand). */
const brandImgs: Partial<Record<'light' | 'dark', HTMLImageElement>> = {};
let brandReady: Promise<void> | null = null;
export function loadBrand(): Promise<void> {
  if (typeof Image === 'undefined') return Promise.resolve();
  brandReady ??= Promise.all((['light', 'dark'] as const).map((k) => new Promise<void>((done) => {
    const img = new Image(); img.onload = () => { brandImgs[k] = img; done(); }; img.onerror = () => done();
    img.src = `${import.meta.env.BASE_URL}brand/maptheclouds-mark-${k}.svg`;
  }))).then(() => undefined);
  return brandReady;
}
/** `alpha`: the mark faded with what it stands on (the end card on the silhouette); 1 everywhere else. */
export function drawBrand(g: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, b: ReturnType<typeof brandBox>, colors: { mono: string; bg?: string }, alpha = 1) {
  const ink = heroInk(colors.bg), img = brandImgs[ink.fill === '#ffffff' ? 'light' : 'dark'];
  g.save();
  g.globalAlpha = BRAND_ALPHA * alpha;
  const mw = b.markH * BRAND_ASPECT;
  if (img) g.drawImage(img, b.x + b.w - mw, b.y, mw, b.markH);
  g.font = `400 ${b.urlSize}px ${colors.mono}`; g.fillStyle = ink.fill; g.textAlign = 'right'; g.textBaseline = 'bottom';
  g.fillText(BRAND_URL, b.x + b.w, b.y + b.h);
  g.restore();
}
