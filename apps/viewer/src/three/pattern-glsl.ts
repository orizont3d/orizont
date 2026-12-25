// The GLSL the material patterns share: joint lines at real sizes, antialiased, that fade to their mean once finer
// than a few pixels, so a far wall or roof does not shimmer. The box-filtered pulse (after slop-newyork, MIT): the
// share of a pixel of width w (in periods) at t that falls inside [a, b] of each period. Sharp up close, the exact
// mean (b - a) once a period is smaller than a pixel, so a row of windows neither aliases nor shimmers in between.
// Kept in step with filteredPulse below (tested).
export const PULSE_GLSL = /* glsl */ `
float pulseIntegral(float t, float a, float b) { return floor(t) * (b - a) + clamp(fract(t), a, b) - a; }
float filteredPulse(float t, float a, float b, float w) {
  w = max(w, 1e-4);
  return clamp((pulseIntegral(t + 0.5 * w, a, b) - pulseIntegral(t - 0.5 * w, a, b)) / w, 0.0, 1.0);
}
`;

/** The TypeScript twin of PULSE_GLSL's filteredPulse, for the tests. */
export function filteredPulse(t: number, a: number, b: number, w: number): number {
  const I = (x: number) => Math.floor(x) * (b - a) + Math.min(Math.max(x - Math.floor(x), a), b) - a;
  const ww = Math.max(w, 1e-4);
  return Math.min(1, Math.max(0, (I(t + 0.5 * ww) - I(t - 0.5 * ww)) / ww));
}

export const PATTERN_GLSL = /* glsl */ `
${PULSE_GLSL}
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
// 1 on a joint line every period (width w, metres) along c, antialiased; faded to its mean as the period nears a pixel.
float joints(float c, float period, float w) {
  float px = fwidth(c);
  float d = abs(fract(c / period + 0.5) - 0.5) * period;
  float line = 1.0 - smoothstep(w * 0.5 - px, w * 0.5 + px, d);
  float fade = clamp(period / (px * 4.0) - 0.5, 0.0, 1.0);
  return mix(w / period, line, fade);
}
// How much of a cell's own tone shows: none once the cells are finer than a few pixels.
float cells(float size, vec2 uv) { return clamp(size / (max(fwidth(uv.x), fwidth(uv.y)) * 4.0) - 0.5, 0.0, 1.0); }
`;
