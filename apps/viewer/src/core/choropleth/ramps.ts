// Color ramps for a choropleth, and the checks that make them usable.
//
// The app has no categorical sequential / diverging ramp for thematic data (its ramps are elevation schemes in
// hypso-ramps.ts and the OKLab interpolation in ok-ramp.ts, which this file reuses), so the ramps below are ColorBrewer
// schemes, "Colorbrewer" by Cynthia Brewer, Mark Harrower and The Pennsylvania State University, http://colorbrewer.org,
// licensed under the Apache License 2.0 (https://www.apache.org/licenses/LICENSE-2.0). Each is the 7-class scheme, resampled
// to 3 to 7 classes in OKLab (even perceptual steps, light to dark for sequential, one hue pair through a light neutral for
// diverging). All five are marked colorblind-safe by ColorBrewer for the 7-class case; `checkRamp` verifies the
// resampled result, it does not assume it.
import { contrast, oklab, okDistance, parseHex, simulateCvd, type Deficiency, type RGB } from '../color';
import { oklabRamp } from '../ok-ramp';

export type RampKind = 'sequential' | 'diverging';
export interface RampDef { id: string; kind: RampKind; label: { en: string; ro: string }; stops: string[] }

export const RAMPS: RampDef[] = [
  { id: 'blues', kind: 'sequential', label: { en: 'Blues', ro: 'Albastru' }, stops: ['#eff3ff', '#c6dbef', '#9ecae1', '#6baed6', '#4292c6', '#2171b5', '#084594'] },
  { id: 'ylgnbu', kind: 'sequential', label: { en: 'Yellow-green-blue', ro: 'Galben-verde-albastru' }, stops: ['#ffffcc', '#c7e9b4', '#7fcdbb', '#41b6c4', '#1d91c0', '#225ea8', '#0c2c84'] },
  { id: 'ylorrd', kind: 'sequential', label: { en: 'Yellow-orange-red', ro: 'Galben-portocaliu-roșu' }, stops: ['#ffffb2', '#fed976', '#feb24c', '#fd8d3c', '#fc4e2a', '#e31a1c', '#b10026'] },
  { id: 'rdbu', kind: 'diverging', label: { en: 'Red to blue', ro: 'Roșu spre albastru' }, stops: ['#b2182b', '#ef8a62', '#fddbc7', '#f7f7f7', '#d1e5f0', '#67a9cf', '#2166ac'] },
  { id: 'puor', kind: 'diverging', label: { en: 'Orange to purple', ro: 'Portocaliu spre violet' }, stops: ['#b35806', '#f1a340', '#fee0b6', '#f7f7f7', '#d8daeb', '#998ec3', '#542788'] },
];

export const ATTRIBUTION = 'Color schemes: ColorBrewer by Cynthia Brewer, Mark Harrower and The Pennsylvania State University (Apache License 2.0).';

export const rampById = (id: string): RampDef | undefined => RAMPS.find((r) => r.id === id);

/** `n` colors (2 to 7) of a ramp. For n = 7 these are the published colors; for fewer, an even OKLab resample. */
export function rampColors(def: RampDef, n: number): string[] {
  if (n >= def.stops.length) return [...def.stops];
  if (n === 1) return [def.stops[def.stops.length - 1]];
  return oklabRamp(def.stops, n) ?? [...def.stops];
}

/** The fill for "no data": a neutral gray that no ramp contains, shown separately in the legend and never used for a value. */
export const NO_DATA_FILL = '#bdbdbd';
export const OUTLINE_DARK = '#14171a', OUTLINE_LIGHT = '#ffffff';

/** Smallest perceptual distance (OKLab) asked between neighbors, normally and as a color-blind viewer sees them. */
export const MIN_STEP = 0.04, MIN_STEP_CVD = 0.03;
export const MIN_OUTLINE_CONTRAST = 3;

const rgb = (h: string) => parseHex(h) as RGB;
const cvdDistance = (a: string, b: string, d: Deficiency) => {
  const x = simulateCvd(a, d), y = simulateCvd(b, d);
  return x && y ? okDistance(x, y) : 0;
};

export interface RampCheck {
  ok: boolean;
  /** Smallest OKLab distance between neighbors, and the smallest under protanopia / deuteranopia / tritanopia. */
  minStep: number;
  minStepCvd: number;
  /** Lightness (OKLab L) rises or falls without turning back (sequential); for diverging, each half is monotonic. */
  ordered: boolean;
  /** The outline chosen per class and its contrast with the fill. */
  outlines: { fill: string; outline: string; contrast: number }[];
  noDataDistinct: boolean;
  problems: string[];
}

/** For each fill, the outline (dark or white) with the higher contrast: a light fill gets a dark line, a dark fill a white one. */
export function outlineFor(fill: string): { outline: string; contrast: number } {
  const d = contrast(fill, OUTLINE_DARK), l = contrast(fill, OUTLINE_LIGHT);
  return d >= l ? { outline: OUTLINE_DARK, contrast: d } : { outline: OUTLINE_LIGHT, contrast: l };
}

export function checkRamp(colors: readonly string[], kind: RampKind = 'sequential'): RampCheck {
  const problems: string[] = [];
  let minStep = Infinity, minStepCvd = Infinity;
  for (let i = 1; i < colors.length; i++) {
    minStep = Math.min(minStep, okDistance(rgb(colors[i - 1]), rgb(colors[i])));
    for (const d of ['protanopia', 'deuteranopia', 'tritanopia'] as Deficiency[]) minStepCvd = Math.min(minStepCvd, cvdDistance(colors[i - 1], colors[i], d));
  }
  if (colors.length < 2) { minStep = Infinity; minStepCvd = Infinity; }
  const L = colors.map((c) => oklab(rgb(c))[0]);
  const mono = (a: number[]) => a.every((v, i) => i === 0 || v <= a[i - 1] + 1e-9) || a.every((v, i) => i === 0 || v >= a[i - 1] - 1e-9);
  let ordered: boolean;
  if (kind === 'sequential') ordered = mono(L);
  else {
    // Diverging: lightness peaks at the neutral middle and falls toward both ends.
    const peak = L.indexOf(Math.max(...L));
    ordered = mono(L.slice(0, peak + 1)) && mono(L.slice(peak));
  }
  const outlines = colors.map((fill) => ({ fill, ...outlineFor(fill) }));
  const noDataDistinct = colors.every((c) => okDistance(rgb(c), rgb(NO_DATA_FILL)) >= MIN_STEP);
  if (minStep < MIN_STEP) problems.push(`neighboring classes are only ${minStep.toFixed(3)} apart (minimum ${MIN_STEP})`);
  if (minStepCvd < MIN_STEP_CVD) problems.push(`neighboring classes are only ${minStepCvd.toFixed(3)} apart for a color-blind viewer (minimum ${MIN_STEP_CVD})`);
  if (!ordered) problems.push('lightness is not ordered along the ramp');
  for (const o of outlines) if (o.contrast < MIN_OUTLINE_CONTRAST) problems.push(`${o.fill} has ${o.contrast.toFixed(2)}:1 against its outline (minimum ${MIN_OUTLINE_CONTRAST}:1)`);
  if (!noDataDistinct) problems.push('a class color is too close to the "no data" gray');
  return { ok: problems.length === 0, minStep, minStepCvd, ordered, outlines, noDataDistinct, problems };
}
