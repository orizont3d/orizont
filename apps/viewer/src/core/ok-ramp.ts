// Colour ramps interpolated in OKLab (even perceptual steps, no muddy middle between two hues), as a plain base
// under a thematic ramp. Pure; the forward OKLab lives in color.ts, the inverse here.
import { oklab, parseHex, type RGB } from './color';

const toSrgb8 = (v: number) => Math.round(255 * Math.min(1, Math.max(0, v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055)));

/** 0..255 channels from OKLab (clamped to the sRGB gamut). */
export function fromOklab([L, a, b]: [number, number, number]): RGB {
  const l = Math.pow(L + 0.3963377774 * a + 0.2158037573 * b, 3), m = Math.pow(L - 0.1055613458 * a - 0.0638541728 * b, 3), s = Math.pow(L - 0.0894841775 * a - 1.291485548 * b, 3);
  return [toSrgb8(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s), toSrgb8(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s), toSrgb8(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s)];
}
const hex = ([r, g, b]: RGB) => `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`;

/** `n` colours (n >= 2) from the first to the last stop, spaced evenly along the ramp in OKLab; null when a stop is not a hex colour. */
export function oklabRamp(stops: string[], n: number): string[] | null {
  const lab = stops.map((c) => parseHex(c)).map((c) => (c ? oklab(c) : null));
  if (lab.length < 2 || lab.some((c) => !c) || !(n >= 2)) return null;
  const L = lab as [number, number, number][];
  return Array.from({ length: n }, (_, i) => {
    const t = (i / (n - 1)) * (L.length - 1), k = Math.min(L.length - 2, Math.floor(t)), u = t - k;
    return hex(fromOklab([0, 1, 2].map((j) => L[k][j] + (L[k + 1][j] - L[k][j]) * u) as [number, number, number]));
  });
}
