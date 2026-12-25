// A theme may ask for soft labels (ui.label-soft "1": Art). Then what the clip's frame writes over the map is in the
// theme's UI face at a regular weight, the name in a near white (ui.label-name) and the details in a muted lighter
// ink (ui.label-detail), and no label stands in a hard box: each glyph has a soft dark halo (a blurred shadow and a
// thin dark stroke under it), and a panel is a blurred dark cloud without an edge. Themes without the token keep
// their boxes and their face.
type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

/** The page's tokens, read once for the page's current theme state (its inline style, class and data attributes: what
 *  the app changes when the theme does) and kept until that changes: not one getComputedStyle per label. */
let cache: { state: string; values: Map<string, string> } | null = null;
const read = (k: string): string => {
  if (typeof document === 'undefined') return '';
  try {
    const el = document.documentElement, state = `${el.getAttribute('style') ?? ''}|${el.className}|${JSON.stringify({ ...el.dataset })}`;
    if (cache?.state !== state) cache = { state, values: new Map() };
    let v = cache.values.get(k);
    if (v === undefined) { v = getComputedStyle(el).getPropertyValue(k).trim(); cache.values.set(k, v); }
    return v;
  } catch { return ''; }
};

/** True when the page's theme asks for soft labels. */
export const softLabels = () => read('--label-soft') === '1';
/** The two inks of a soft label: the name and its details (the tested values of themes/art; AA over the brightest ground). */
export const softInks = () => ({ name: read('--label-name') || 'rgba(216, 212, 234, 0.85)', detail: read('--label-detail') || 'rgba(185, 180, 214, 0.9)' });
/** The halo: its blur in px for a text of `size` px, and its strength. */
export const HALO = { blur: 0.3, alpha: 0.8, stroke: 0.55 };

/** A text with its soft dark halo, in the context's own font, fill and alignment. */
export function haloText(g: Ctx, text: string, x: number, y: number, size: number) {
  g.save();
  g.shadowColor = `rgba(0, 0, 0, ${HALO.alpha})`; g.shadowBlur = Math.max(4, HALO.blur * size); g.shadowOffsetX = 0; g.shadowOffsetY = 0;
  g.lineJoin = 'round'; g.lineWidth = 2; g.strokeStyle = `rgba(0, 0, 0, ${HALO.stroke})`;
  g.strokeText(text, x, y);
  g.fillText(text, x, y); g.fillText(text, x, y);
  g.restore();
}

/** A text as the theme asks: with the halo under soft labels, plain otherwise. */
export function labelText(g: Ctx, text: string, x: number, y: number, size: number, soft = softLabels()) {
  if (soft) haloText(g, text, x, y, size); else g.fillText(text, x, y);
}

/** A panel as the theme asks: the theme's box, or under soft labels a blurred dark cloud without an edge (only the
 *  shadow of the box is drawn: the box itself is cast from outside the frame). */
export function labelPanel(g: Ctx, x: number, y: number, w: number, h: number, panel: string, alpha: number, soft = softLabels()) {
  g.save();
  if (!soft) { g.globalAlpha = alpha; g.fillStyle = panel; g.fillRect(x, y, w, h); g.restore(); return; }
  const far = 100000, inset = Math.min(w, h) * 0.12;
  g.globalAlpha = Math.min(1, alpha * 0.75); g.fillStyle = '#000000'; g.shadowColor = 'rgba(0, 0, 0, 0.85)'; g.shadowBlur = Math.max(10, Math.min(w, h) * 0.35); g.shadowOffsetX = far; g.shadowOffsetY = 0;
  g.fillRect(x + inset - far, y + inset, Math.max(1, w - 2 * inset), Math.max(1, h - 2 * inset));
  g.restore();
}
