// Buildings colored by height as a turning hue (fx.extrusion.mode 'hue'): the hue moves `turn` of a full circle per
// metre from `offset` (0.003 = one turn every ~333 m), at one saturation and value, written as color stops every
// `step` metres up to `maxH` for a fill-extrusion-color interpolation. A height that is not known never enters the
// scale (the buildings module draws it low, in the unknown color). Pure: the numbers and the colors.

export interface HeightHue {
  /** Share of the hue circle per metre of height. */
  turn: number;
  /** The hue at 0 m, 0..1. */
  offset: number;
  saturation: number;
  value: number;
  /** Metres between two stops, and the height of the last stop. */
  step: number;
  maxH: number;
  /** A glow at the foot of each building in its height's color, 0..1 (0 = none): the color reads as light. */
  glow: number;
  glowWidth: number;
  /** With fx.extrusion.shader (three/volumes-layer.ts), a building with
   *  a known height gives a little light of its own in its height's color (`emissive`, added to the frame) and sends
   *  `bloom` times that color to the selective bloom (fx.bloom, half resolution). A building with no height: matte, no
   *  light, no bloom. 0 = off (the MapLibre look, the same colors). */
  emissive: number;
  bloom: number;
}

export const HEIGHT_HUE: HeightHue = { turn: 0.003, offset: 0.62, saturation: 0.72, value: 0.92, step: 15, maxH: 330, glow: 0, glowWidth: 10, emissive: 0, bloom: 0 };

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

/** HSV (each 0..1) to '#rrggbb'. */
export function hsv2rgb(h: number, s: number, v: number): string {
  const k = (n: number) => (n + h * 6) % 6;
  const f = (n: number) => v - v * s * Math.max(0, Math.min(k(n), 4 - k(n), 1));
  const to = (x: number) => Math.round(clamp(x, 0, 1) * 255).toString(16).padStart(2, '0');
  return `#${to(f(5))}${to(f(3))}${to(f(1))}`;
}

/** The color of a height in metres (negative heights as 0). */
export function heightHueColor(h: number, look: Pick<HeightHue, 'turn' | 'offset' | 'saturation' | 'value'> = HEIGHT_HUE): string {
  const hue = (((look.offset + Math.max(0, h) * look.turn) % 1) + 1) % 1;
  return hsv2rgb(hue, clamp(look.saturation, 0, 1), clamp(look.value, 0, 1));
}

/** The stops of the interpolation: height, color, height, color... from 0 to `maxH` every `step` (at least 2 stops). */
export function heightHueStops(look: Pick<HeightHue, 'turn' | 'offset' | 'saturation' | 'value' | 'step' | 'maxH'> = HEIGHT_HUE): (number | string)[] {
  const step = Math.max(1, look.step), maxH = Math.max(step, look.maxH);
  const stops: (number | string)[] = [];
  for (let h = 0; h <= maxH; h += step) stops.push(h, heightHueColor(h, look));
  return stops;
}

/** The legend's ticks: `n` evenly spaced heights from 0 to `maxH`, each with its color. */
export function heightHueLegend(look: Pick<HeightHue, 'turn' | 'offset' | 'saturation' | 'value' | 'maxH'> = HEIGHT_HUE, n = 5): { h: number; color: string }[] {
  const count = Math.max(2, Math.round(n));
  return Array.from({ length: count }, (_, i) => { const h = Math.round((look.maxH * i) / (count - 1)); return { h, color: heightHueColor(h, look) }; });
}

/** What the buildings' shader receives for the hue's light (three/volumes-layer.ts): the unknown height's color (the
 *  one the buildings module paints, so a building in it never lights) and the two strengths; zeros out of mode 'hue'. */
export function hueLight(mode: string, look: Pick<HeightHue, 'emissive' | 'bloom'>, unknown: string): { unknown: string; emissive: number; bloom: number } {
  const on = mode === 'hue';
  return { unknown, emissive: on ? Math.max(0, look.emissive ?? 0) : 0, bloom: on ? Math.max(0, look.bloom ?? 0) : 0 };
}
