// `?treeSheet=1` shows the tree models side by side, as the map's layer
// renders them (the legend's pictures, core/tree-thumbs.ts): on top at the step's scale (the tallest and the lowest tree of the
// look at the map's camera now, the same formula as the legend), below at the species legend's size, each over the hexagons'
// green ramp and the panel, with its name and its November color. A fixed panel over the map; a click closes it. Debug only.
import type { Map as MLMap } from 'maplibre-gl';
import { heightPx } from '../core/kit-layers';
import { KIT_RAMP } from '../core/kit-colors';
import { SWATCH_TREE_PX, onTreeThumbs, thumbAspect, thumbRect, treeThumb } from '../core/tree-thumbs';

export const treeSheetOn = (search: string) => new URLSearchParams(search).get('treeSheet') === '1';
export interface SheetModel { key: string; label: string; color: string }

let panel: HTMLCanvasElement | null = null;
let stop: (() => void) | null = null;

/** Draws (or draws again) the sheet for `models` with the step's two heights in meters. */
export function showTreeSheet(m: MLMap, models: SheetModel[], heightsM: [number, number]) {
  if (typeof document === 'undefined') return;
  const draw = () => {
    const have = models.filter((x) => treeThumb(x.key));
    if (!have.length) return;
    const z = m.getZoom(), lat = m.getCenter().lat, pitch = m.getPitch();
    const [hiPx, loPx] = heightsM.map((x) => heightPx(x, z, lat, pitch));
    const col = Math.max(...have.map((x) => thumbAspect(treeThumb(x.key)!) * hiPx)) + 40, W = Math.max(640, col * have.length + 40);
    const H = 70 + hiPx + 60 + SWATCH_TREE_PX * 2 + 90, dpr = window.devicePixelRatio || 1;
    if (!panel) {
      panel = document.createElement('canvas');
      Object.assign(panel.style, { position: 'fixed', left: '12px', top: '12px', zIndex: '9999', boxShadow: '0 2px 12px rgba(0,0,0,.35)', cursor: 'pointer' });
      panel.title = 'Tree models (click to close)';
      panel.setAttribute('role', 'img');
      panel.addEventListener('click', () => { panel?.remove(); panel = null; stop?.(); stop = null; });
      document.body.appendChild(panel);
    }
    panel.setAttribute('aria-label', `Tree models: ${have.map((x) => x.label).join(', ')}`);
    panel.width = Math.round(W * dpr); panel.height = Math.round(H * dpr); panel.style.width = `${W}px`; panel.style.height = `${H}px`;
    const g = panel.getContext('2d')!;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = '#f4f4f2'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#111'; g.font = '600 14px system-ui, sans-serif'; g.textBaseline = 'top';
    g.fillText(`At the step's scale (zoom ${z.toFixed(2)}, pitch ${pitch.toFixed(0)}): ${heightsM[0]} m and ${heightsM[1]} m`, 16, 12);
    const base1 = 50 + hiPx;
    // the ramp under the trees, a band per step
    KIT_RAMP.forEach((c, i) => { g.fillStyle = c; g.fillRect(0, base1 + i * 4, W, 4); });
    have.forEach((x, i) => {
      const t = treeThumb(x.key)!, cx = 20 + col * (i + 0.5);
      for (const [hp, dx] of [[hiPx, -0.18], [loPx, 0.3]] as const) { const r = thumbRect(t, cx + dx * col, base1, hp); g.drawImage(t.img, r.x, r.y, r.w, r.h); }
    });
    const base2 = base1 + 40 + SWATCH_TREE_PX;
    g.fillStyle = '#111'; g.fillText(`At the legend's size (${SWATCH_TREE_PX} px at 1080p)`, 16, base1 + 22);
    have.forEach((x, i) => {
      const t = treeThumb(x.key)!, cx = 20 + col * (i + 0.5), r = thumbRect(t, cx, base2, SWATCH_TREE_PX);
      g.drawImage(t.img, r.x, r.y, r.w, r.h);
      g.fillStyle = x.color; g.fillRect(cx - 30, base2 + 12, 14, 14); g.strokeStyle = '#111'; g.strokeRect(cx - 30, base2 + 12, 14, 14);
      g.fillStyle = '#111'; g.font = '500 13px system-ui, sans-serif'; g.fillText(x.label, cx - 12, base2 + 12); g.fillText(x.color, cx - 12, base2 + 30);
    });
  };
  stop?.(); stop = onTreeThumbs(draw);
  draw();
}
