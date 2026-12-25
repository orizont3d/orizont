// The film grade for an export (slop-newyork item 9, after the post-processing chain of slop-newyork, MIT): in
// linear light, exposure and white balance first, so the bloom's threshold follows the exposed picture; a bloom whose
// input is peak-limited with R, G and B scaled together (a neon keeps its colour in its halo instead of going white);
// then contrast on the luminance around middle grey (0.18), so no hue moves; vibrance (more saturation where the
// colour is dull); a split tone that multiplies (cool shadows, warm lights) without lifting the black. Only on export
// and only when asked in the export dialog: the live map keeps its CSS filters, so by default a clip matches the map.
// ui/grade-gl.ts runs it in WebGL2; gradeLinear is its TypeScript twin, tested.
import type { GradeLook } from './grade';

export type RGB = [number, number, number];
export interface FilmGrade { exposure: number; wb: RGB; bloom: number; threshold: number; contrast: number; vibrance: number; shadow: RGB; highlight: RGB }

const PRESETS: Record<GradeLook['lut'], Pick<FilmGrade, 'contrast' | 'vibrance' | 'shadow' | 'highlight'>> = {
  '': { contrast: 1, vibrance: 0, shadow: [1, 1, 1], highlight: [1, 1, 1] },
  'warm-film': { contrast: 1.06, vibrance: 0.1, shadow: [0.97, 1, 1.04], highlight: [1.05, 1, 0.94] },
  'cool-steel': { contrast: 1.08, vibrance: -0.12, shadow: [0.95, 1, 1.06], highlight: [0.99, 1, 1.02] },
  faded: { contrast: 0.92, vibrance: -0.18, shadow: [1.02, 1.01, 1], highlight: [1, 1, 0.99] },
  // Gentle, photographic.
  'day-photo': { contrast: 1.04, vibrance: 0.06, shadow: [0.99, 1, 1.02], highlight: [1.01, 1, 0.99] },
  'golden-photo': { contrast: 1.06, vibrance: 0.08, shadow: [0.96, 0.99, 1.05], highlight: [1.06, 1, 0.92] },
  // The same split tone as the live SVG table (core/tone.ts): violet shadows, magenta-leaning lights.
  'neon-night': { contrast: 1.08, vibrance: 0.14, shadow: [0.96, 0.99, 1.08], highlight: [1.05, 0.99, 1.03] },
  // His three looks (js/post-processing.js LOOKS and outputNode): the contrast, his saturation gain plus his 0.10
  // vibrance as one vibrance, his split tone (cool shadows, warm lights) as it is.
  'film-day': { contrast: 1.10, vibrance: 0.16, shadow: [0.965, 1.005, 1.045], highlight: [1.035, 1.005, 0.965] },
  'film-golden': { contrast: 1.12, vibrance: 0.18, shadow: [0.965, 1.005, 1.045], highlight: [1.035, 1.005, 0.965] },
  'film-night': { contrast: 1.08, vibrance: 0.16, shadow: [0.965, 1.005, 1.045], highlight: [1.035, 1.005, 0.965] },
};

/** The film grade for a grade look: its LUT's preset, its exposure, its warmth as a white balance; a light bloom. */
export function filmGradeOf(g: GradeLook): FilmGrade {
  const w = Math.max(-1, Math.min(1, g.warmth));
  return { exposure: g.exposure, wb: [1 + 0.08 * w, 1, 1 - 0.08 * w], bloom: 0.12, threshold: 0.8, ...PRESETS[g.lut] };
}

/** The bloom's input limiter: a colour brighter than `peak` is scaled down whole, keeping its hue. */
export const peakLimit = (c: RGB, peak = 1): RGB => { const m = Math.max(c[0], c[1], c[2], peak); return [c[0] * peak / m, c[1] * peak / m, c[2] * peak / m]; };

/** The grade of one linear colour (no bloom): the TypeScript twin of FILM_GRADE_GLSL's grade(). */
export function gradeLinear(c: RGB, p: FilmGrade): RGB {
  let r = c[0] * p.exposure * p.wb[0], g = c[1] * p.exposure * p.wb[1], b = c[2] * p.exposure * p.wb[2];
  const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  const k = Math.pow(Math.max(luma, 1e-4) / 0.18, p.contrast - 1);
  r *= k; g *= k; b *= k;
  const l2 = luma * k;
  const sat = Math.max(r, g, b) - Math.min(r, g, b);
  const v = 1 + p.vibrance * (1 - Math.min(1, sat));
  r = l2 + (r - l2) * v; g = l2 + (g - l2) * v; b = l2 + (b - l2) * v;
  const t = Math.min(1, Math.max(0, l2));
  const s = t * t * (3 - 2 * t);
  return [r * (p.shadow[0] + (p.highlight[0] - p.shadow[0]) * s), g * (p.shadow[1] + (p.highlight[1] - p.shadow[1]) * s), b * (p.shadow[2] + (p.highlight[2] - p.shadow[2]) * s)];
}

export const FILM_GRADE_GLSL = /* glsl */ `
uniform float uExposure; uniform vec3 uWb; uniform float uContrast; uniform float uVibrance; uniform vec3 uShadow; uniform vec3 uHighlight;
vec3 grade(vec3 c) {
  c *= uExposure * uWb;
  float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
  float k = pow(max(luma, 1e-4) / 0.18, uContrast - 1.0);
  c *= k;
  float l2 = luma * k;
  float sat = max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b));
  c = vec3(l2) + (c - vec3(l2)) * (1.0 + uVibrance * (1.0 - min(1.0, sat)));
  return c * mix(uShadow, uHighlight, smoothstep(0.0, 1.0, clamp(l2, 0.0, 1.0)));
}`;
