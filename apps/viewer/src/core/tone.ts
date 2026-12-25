// A photographic tone curve and a green suppression on the map's last picture, the one place
// where every layer (MapLibre's fill-extrusions, the three layers, the sky) is already composed, so they keep one tone.
// The curve is AgX's (three r186 tonemapping_pars_fragment, MIT: log2 encoding between AgxMinEv and AgxMaxEv, the
// default contrast polynomial, the 2.2 display power) applied per channel to the sRGB picture taken back to linear and
// exposed, mixed with the picture as it was (`toneMix`), baked as a lookup table; AgX's inset / outset matrices are
// left out (the input is already a display picture, not scene light). The green suppression after the
// look of threejs-conference ( cyberpunkLook.js suppressGreen, MIT): g = mix(g, luma, k), so grass and trees stop reading
// neon under a warm light. Both as one SVG filter (feComponentTransfer + feColorMatrix) referenced by the CSS filter
// on the map and by the export's canvas filter (ui/grade-draw.ts): no extra WebGL pass.
import type { GradeLook } from './grade';

const AGX_MIN_EV = -12.47393, AGX_MAX_EV = 4.026069;
const s2l = (x: number) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4);
const l2s = (x: number) => (x <= 0.0031308 ? x * 12.92 : 1.055 * x ** (1 / 2.4) - 0.055);

/** AgX's curve on one linear value: display-linear out, 0..~0.59 (sRGB ~0.79) for 0..1 in. */
export function agx(x: number): number {
  let v = Math.log2(Math.max(x, 1e-10));
  v = Math.min(1, Math.max(0, (v - AGX_MIN_EV) / (AGX_MAX_EV - AGX_MIN_EV)));
  const x2 = v * v, x4 = x2 * x2;
  const e = 15.5 * x4 * x2 - 40.14 * x4 * v + 31.96 * x4 - 6.868 * x2 * v + 0.4298 * x2 + 0.1191 * v - 0.00232;
  return Math.max(0, e) ** 2.2;
}

/** One sRGB channel value (0..1) through the look's curve. */
export function toneOf(x: number, g: Pick<GradeLook, 'tone' | 'toneExposure' | 'toneMix'>): number {
  if (g.tone !== 'agx') return x;
  const t = l2s(Math.min(1, agx(s2l(Math.min(1, Math.max(0, x))) * g.toneExposure)));
  return x + (t - x) * Math.min(1, Math.max(0, g.toneMix));
}

/** The curve as an feComponentTransfer table (n + 1 values, 0..1). Monotonic for every exposure > 0. */
export const toneTable = (g: Pick<GradeLook, 'tone' | 'toneExposure' | 'toneMix'>, n = 64) => Array.from({ length: n + 1 }, (_, i) => toneOf(i / n, g));

/** The look's recipe, optional so the older callers stay as they were. */
type LutOf = { lut?: GradeLook['lut'] };

/** The night's split tone as three per-channel tables (sRGB in and out, n + 1 values). The shadows lean to
 *  blue-violet, the lights lean magenta (red up, green barely down), black and white stay where they are: s(x) = 6.75 x (1-x)^2
 *  peaks at a third, h(x) = 6.75 x^2 (1-x) at two thirds, both 0 at the ends; small weights keep every table monotonic.
 *  A split tone multiplies the picture's own colours (after slop-newyork's film grade, MIT, item 9; the cyberpunk
 *  palette after the threejs-conference cyberpunkLook neonNoir, MIT): it does not paint a colour that is not there. */
// 12:32: the lush green stays readable at night, so green moves least (the parks and the
// trees keep their hue under the neon; tested on a park green and a lamp-lit leaf).
export const NEON_NIGHT = { r: [-0.03, 0.04], g: [-0.005, -0.008], b: [0.06, 0.025] } as const;
export function neonNightTables(n = 32): { r: number[]; g: number[]; b: number[] } {
  const at = (w: readonly [number, number]) => Array.from({ length: n + 1 }, (_, i) => {
    const x = i / n, s = 6.75 * x * (1 - x) ** 2, h = 6.75 * x * x * (1 - x);
    return Math.min(1, Math.max(0, x + w[0] * s + w[1] * h));
  });
  return { r: at(NEON_NIGHT.r), g: at(NEON_NIGHT.g), b: at(NEON_NIGHT.b) };
}

/** feColorMatrix values (4 x 5) for g = mix(g, luma, k), Rec. 709 luma. */
export function suppressGreenMatrix(k: number): number[] {
  const c = Math.min(1, Math.max(0, k));
  return [1, 0, 0, 0, 0, 0.2126 * c, 1 - c + 0.7152 * c, 0.0722 * c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0];
}

/** Is there anything for the SVG filter to do? */
export const toneOn = (g: Pick<GradeLook, 'tone' | 'suppressGreen'> & LutOf) => g.tone === 'agx' || g.suppressGreen > 0 || g.lut === 'neon-night';

/** A stable id per set of values (the same look, the same filter element). */
export const toneFilterId = (g: Pick<GradeLook, 'tone' | 'toneExposure' | 'toneMix' | 'suppressGreen'> & LutOf) =>
  `od-tone-${g.tone || 'none'}-${Math.round(g.toneExposure * 100)}-${Math.round(g.toneMix * 100)}-${Math.round(g.suppressGreen * 100)}${g.lut === 'neon-night' ? '-neon' : ''}`;

/** The filter element's markup (sRGB interpolation, so the table reads the picture's own values). */
export function toneFilterMarkup(g: Pick<GradeLook, 'tone' | 'toneExposure' | 'toneMix' | 'suppressGreen'> & LutOf): string {
  const parts: string[] = [];
  if (g.suppressGreen > 0) parts.push(`<feColorMatrix type="matrix" values="${suppressGreenMatrix(g.suppressGreen).map((v) => +v.toFixed(5)).join(' ')}"/>`);
  if (g.tone === 'agx') { const t = toneTable(g).map((v) => v.toFixed(4)).join(' '); parts.push(`<feComponentTransfer><feFuncR type="table" tableValues="${t}"/><feFuncG type="table" tableValues="${t}"/><feFuncB type="table" tableValues="${t}"/></feComponentTransfer>`); }
  // The night's split tone after the curve (one filter, one pass: the curve, then the colour).
  if (g.lut === 'neon-night') { const t = neonNightTables(); const v = (a: number[]) => a.map((x) => x.toFixed(4)).join(' '); parts.push(`<feComponentTransfer><feFuncR type="table" tableValues="${v(t.r)}"/><feFuncG type="table" tableValues="${v(t.g)}"/><feFuncB type="table" tableValues="${v(t.b)}"/></feComponentTransfer>`); }
  return `<filter id="${toneFilterId(g)}" color-interpolation-filters="sRGB" x="0" y="0" width="100%" height="100%">${parts.join('')}</filter>`;
}

/** Puts the look's filter in the document once (a hidden SVG); returns the CSS `url(#id)`, '' when nothing to do or
 *  outside a browser. */
export function ensureToneFilter(g: Pick<GradeLook, 'tone' | 'toneExposure' | 'toneMix' | 'suppressGreen'> & LutOf): string {
  if (!toneOn(g)) return '';
  const id = toneFilterId(g);
  if (typeof document === 'undefined' || !document.body) return '';
  if (!document.getElementById(id)) {
    let svg = document.getElementById('od-tone-filters') as Element | null;
    if (!svg) {
      const el = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg = el;
      el.id = 'od-tone-filters'; el.setAttribute('aria-hidden', 'true'); el.setAttribute('width', '0'); el.setAttribute('height', '0');
      el.style.position = 'absolute'; el.style.width = '0'; el.style.height = '0'; el.style.overflow = 'hidden';
      document.body.appendChild(el);
    }
    svg.insertAdjacentHTML('beforeend', toneFilterMarkup(g));
  }
  return `url(#${id})`;
}
