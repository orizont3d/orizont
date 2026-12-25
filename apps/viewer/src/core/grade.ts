import { ensureToneFilter, toneOn } from './tone';

// Vignette, grain and a colour grade on the export frames: the film look of a clip, drawn after the map and before
// the cards. Pure numbers here; ui/grade-draw.ts paints them. Off by default.

export const GRADE = {
  /** Darkening at the corners, 0..1. */
  vignette: 0,
  /** Where the darkening starts, share of the half-diagonal. */
  vignetteRadius: 0.55,
  /** The vignette on the map in the app too (Explore and Play), the same two stops as on the export frames;
   *  off = the vignette only in the export, as before. */
  vignetteLive: false,
  /** Film grain strength, 0..1 (a seeded noise per frame: the same clip gives the same grain). */
  grain: 0,
  /** Warm (+) / cool (-) shift, -1..1. */
  warmth: 0,
  /** Exposure, 1 = as is. */
  exposure: 1,
  /** A subtle colour grade per look ('' = none), on the export frames and, with `live`, on the map too. */
  lut: '' as '' | 'warm-film' | 'cool-steel' | 'faded' | 'day-photo' | 'golden-photo' | 'neon-night' | 'film-day' | 'film-golden' | 'film-night',
  live: false,
  /** AgX's tone curve on the picture (core/tone.ts), its exposure and its share. */
  tone: '' as '' | 'agx',
  toneExposure: 1.4,
  toneMix: 0.6,
  /** Green pulled towards its luma, 0..1 (after the threejs-conference suppressGreen, MIT); 0.1-0.2 is enough. */
  suppressGreen: 0,
};
export type GradeLook = typeof GRADE;

/** Is anything on? (so the export skips the extra passes otherwise) */
export const gradeOn = (g: GradeLook) => g.vignette > 0 || g.grain > 0 || g.warmth !== 0 || g.exposure !== 1 || !!g.lut || toneOn(g);

/** The vignette as its two stops, the one formula of the app and the export: white (no change) up to `inner`
 *  (share of the frame's half-diagonal), then a straight line down to the grey `edge` (0..255) at the corner, multiplied
 *  onto the picture. Null when there is none. Still, so the same in every frame and under reduced motion. */
export function vignetteStops(g: Pick<GradeLook, 'vignette' | 'vignetteRadius'>): { inner: number; edge: number } | null {
  if (!(g.vignette > 0)) return null;
  const inner = Math.min(0.999, Math.max(0, Number.isFinite(g.vignetteRadius) ? g.vignetteRadius : GRADE.vignetteRadius));
  return { inner, edge: Math.round(255 * (1 - Math.min(1, g.vignette))) };
}

/** The share of the picture's light kept at a distance `d` from the centre (share of the half-diagonal, 1 = corner). */
export function vignetteFactor(g: Pick<GradeLook, 'vignette' | 'vignetteRadius'>, d: number): number {
  const s = vignetteStops(g);
  if (!s) return 1;
  const t = Math.min(1, Math.max(0, (d - s.inner) / (1 - s.inner)));
  return 1 + (s.edge / 255 - 1) * t;
}

/** The same vignette as a CSS background for the layer over the live map (multiplied, ui: .map-vignette): a circle to
 *  the farthest corner is the canvas gradient's half-diagonal. '' when there is none. */
export function vignetteCss(g: Pick<GradeLook, 'vignette' | 'vignetteRadius'>): string {
  const s = vignetteStops(g);
  return s ? `radial-gradient(circle farthest-corner at 50% 50%, rgb(255,255,255) ${(s.inner * 100).toFixed(2)}%, rgb(${s.edge},${s.edge},${s.edge}) 100%)` : '';
}

/** The overlay colour and its opacity that shift the frame warm or cool (soft-light-like, kept gentle). */
export function warmthOverlay(warmth: number): { colour: string; alpha: number } | null {
  if (!warmth) return null;
  return warmth > 0 ? { colour: '#ff9a3c', alpha: Math.min(0.35, warmth * 0.35) } : { colour: '#3c8cff', alpha: Math.min(0.35, -warmth * 0.35) };
}

/** A deterministic 0..1 noise for pixel i of frame f (mulberry-like hash): the grain is the same on every export. */
export function grainNoise(i: number, f: number): number {
  let x = (i * 374761393 + f * 668265263) | 0;
  x = Math.imul(x ^ (x >>> 13), 1274126177);
  x ^= x >>> 16;
  return ((x >>> 0) % 10000) / 10000;
}

/** The grades: small, gentle CSS filter recipes (no lookup texture), the same on the map and the clip. */
export const LUTS: Record<Exclude<GradeLook['lut'], ''>, string> = {
  'warm-film': 'sepia(0.12) saturate(1.06) contrast(1.04)',
  'cool-steel': 'saturate(0.88) hue-rotate(-6deg) contrast(1.05)',
  faded: 'saturate(0.82) contrast(0.94) brightness(1.03)',
  // Photographic, not a filter: a touch of contrast and saturation over the tone curve.
  'day-photo': 'saturate(1.06) contrast(1.05)',
  'golden-photo': 'sepia(0.08) saturate(1.1) contrast(1.06)',
  // The night's look; the split tone itself (violet shadows, magenta-leaning lights) is a
  // per-channel table in the same SVG filter as the tone curve (core/tone.ts neonNightTables), this is only the rest.
  'neon-night': 'saturate(1.14) contrast(1.05)',
  // The camera looks of slop-newyork (MIT, js/post-processing.js LOOKS: midday, golden, midnight), their
  // contrast and saturation; the exact chain (pivot at 0.18, vibrance, split tone) is the export's film grade.
  'film-day': 'saturate(1.06) contrast(1.10)',
  'film-golden': 'saturate(1.08) contrast(1.12)',
  'film-night': 'saturate(1.06) contrast(1.08)',
};

/** The map's CSS filter for a grade: the look's LUT, the exposure and the warmth; '' when there is nothing to do. */
export function gradeFilter(g: GradeLook): string {
  const parts: string[] = [];
  // The tone curve and the green first (core/tone.ts, an SVG filter in the document), then the CSS recipe.
  const tone = ensureToneFilter(g);
  if (tone) parts.push(tone);
  if (g.lut) parts.push(LUTS[g.lut]);
  if (g.exposure !== 1) parts.push(`brightness(${g.exposure.toFixed(3)})`);
  if (g.warmth > 0) parts.push(`sepia(${(g.warmth * 0.25).toFixed(3)})`);
  if (g.warmth < 0) parts.push(`hue-rotate(${(g.warmth * 12).toFixed(1)}deg)`);
  return parts.join(' ');
}

/** The export frame's filter for the look's curve and recipe (ui/grade-draw.ts); '' = none. Exposure and warmth
 *  stay as the export draws them (passes of their own). */
export function gradeLutFilter(g: GradeLook): string {
  return [ensureToneFilter(g), g.lut ? LUTS[g.lut] : ''].filter(Boolean).join(' ');
}
