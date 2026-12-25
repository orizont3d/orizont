// Colours from the themes and the tuning panel: '#rrggbb' or '#rgb' to 0..255 channels, one parser for every module.

export type RGB = [number, number, number];

/** '#rrggbb' or '#rgb' (with or without '#', spaces ignored) to channels; null for anything else (a name, rgba()). */
export function parseHex(c: string): RGB | null {
  const h = c.trim().replace('#', '');
  const s = h.length === 3 ? h.split('').map((x) => x + x).join('') : h;
  if (!/^[0-9a-fA-F]{6}$/.test(s)) return null;
  return [parseInt(s.slice(0, 2), 16), parseInt(s.slice(2, 4), 16), parseInt(s.slice(4, 6), 16)];
}

/** WCAG relative luminance (0 black .. 1 white) of a hex colour; null when it is not one. */
export function luminance(hex: string): number | null {
  const rgb = parseHex(hex);
  if (!rgb) return null;
  const [r, g, b] = rgb.map((v) => v / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio of two hex colours (1 .. 21); NaN when either is not one. */
export function contrast(a: string, b: string): number {
  const la = luminance(a), lb = luminance(b);
  if (la === null || lb === null) return NaN;
  const [hi, lo] = la > lb ? [la, lb] : [lb, la];
  return (hi + 0.05) / (lo + 0.05);
}

// Colour vision (the course audit, V2 / V3): what a palette looks like to the colour-blind, and whether a sequential
// ramp grows evenly in lightness. Machado, Oliveira and Fernandes (2009) full-severity matrices on linear RGB; OKLab
// (Ottosson 2020) for lightness and colour distance.
const toLinear = (v: number) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const toSrgb = (v: number) => { const c = Math.min(1, Math.max(0, v)); return Math.round(255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055)); };

export type Deficiency = 'protanopia' | 'deuteranopia' | 'tritanopia';
export const MACHADO: Record<Deficiency, number[]> = {
  protanopia: [0.152286, 1.052583, -0.204868, 0.114503, 0.786281, 0.099216, -0.003882, -0.048116, 1.051998],
  deuteranopia: [0.367322, 0.860646, -0.227968, 0.280085, 0.672501, 0.047413, -0.01182, 0.04294, 0.968881],
  tritanopia: [1.255528, -0.076749, -0.178779, -0.078411, 0.930809, 0.147602, 0.004733, 0.691367, 0.3039],
};

/** The colour as seen with a full colour vision deficiency. */
export function simulateCvd(hex: string, d: Deficiency): RGB | null {
  const rgb = parseHex(hex);
  if (!rgb) return null;
  const [r, g, b] = rgb.map(toLinear), m = MACHADO[d];
  return [toSrgb(m[0] * r + m[1] * g + m[2] * b), toSrgb(m[3] * r + m[4] * g + m[5] * b), toSrgb(m[6] * r + m[7] * g + m[8] * b)];
}

/** OKLab of 0..255 channels: [L 0..1, a, b]. */
export function oklab([R, G, B]: RGB): [number, number, number] {
  const r = toLinear(R), g = toLinear(G), b = toLinear(B);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}

/** Perceptual distance of two colours (OKLab, ~0.02 = just noticeable side by side). */
export const okDistance = (a: RGB, b: RGB) => { const p = oklab(a), q = oklab(b); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); };
