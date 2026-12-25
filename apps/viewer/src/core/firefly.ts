// The firefly look (fx.firefly): data that glows on a nearly black map. Every point and line is drawn three times:
// a wide, soft halo in its color, a smaller and brighter halo of the same hue over it, and a small white core, so
// where many of them overlap the light adds up and where there is one it still reads. The basemap under them is
// veiled almost to black, so nothing competes with the data. Not fx.fireflies: this is a way
// of drawing what the data already has (the mapped street lamps, the recorded flights), nothing is added to it.
// Pure: the looks and the numbers; the map layers are in map/firefly.ts.

export interface FireflyLook {
  enabled: boolean;
  /** How bright the halos are, 0..2 (1 = as designed; the opacities are capped at 1). */
  intensity: number;
  /** The outer halo's radius in px at z16 (points) and half its width (lines); it shrinks with the zoom. */
  radius: number;
  /** The glow's color; '' = the line's own color, and the theme's accent for the points. */
  color: string;
  /** The core's color (white: the hottest part of the light). */
  core: string;
  /** The core's size as a share of the outer halo, 0.05..0.5. */
  coreShare: number;
  /** The map's line layers that glow (comma-separated ids). */
  layers: string;
  /** Only the lines whose property of this name is truthy glow (e.g. 'low': the flights' low tracks); '' = all. */
  only: string;
  /** The place's mapped street lamps as glowing points (OSM highway=street_lamp: only the mapped ones). */
  lamps: boolean;
  /** The veil over the basemap, under the data: 0 = none, 0.9 = nearly black. */
  veil: number;
  veilColor: string;
  /** The lines' glow colour, apart from the lamps' ('' = `color`, then the line's own). */
  lineColor?: string;
  /** The points' slow breathing on the clip's clock: its depth 0..0.6 (0 = still) and its period in clock seconds.
   *  Still for a visitor who asked for less motion. */
  twinkle: number;
  period: number;
  /** The lights follow the real Sun on the clock: whole while it is `sunFrom` degrees under the horizon or lower,
   *  gone once it is `sunGone` degrees over it (the lights go out with the dawn); the veil lifts with them. */
  bySun: boolean;
  sunFrom: number;
  sunGone: number;
}

export const FIREFLY: FireflyLook = { enabled: false, intensity: 1, radius: 18, color: '', core: '#ffffff', coreShare: 0.16, layers: 'od:zboruri,od:rute-aeriene', only: '', lamps: true, veil: 0.6, veilColor: '#05070c', lineColor: '', twinkle: 0, period: 600, bySun: false, sunFrom: -6, sunGone: 2 };

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

/** A line layer's filter narrowed to the features whose property `only` is truthy (a property name of letters,
 *  digits, _ and -; anything else or '' leaves the filter as it is). */
export function fireflyFilter(filter: unknown, only: string): unknown {
  const key = only.trim();
  if (!/^[\w-]+$/.test(key)) return filter;
  const cond = ['to-boolean', ['get', key]];
  return filter ? ['all', filter, cond] : cond;
}

/** The layer ids of `layers` (trimmed, no empties, no repeats). */
export const fireflyIds = (layers: string): string[] => [...new Set(layers.split(',').map((x) => x.trim()).filter(Boolean))];

export interface FireflyPass { /** 'outer' | 'inner' | 'core' */ part: 'outer' | 'inner' | 'core'; /** px at z16. */ size: number; /** 0..1 (1 = wholly soft). */ blur: number; opacity: number; core: boolean }

/** The three passes of one light, widest first: the outer halo (the whole radius, wholly blurred, faint), the inner
 *  halo (45% of it, brighter: two layers of one hue, the upper one smaller) and the core (`coreShare` of it, nearly
 *  sharp, in the core color). `intensity` scales the halos; the core stays readable (at least 0.6) while any light
 *  is left, and all three are gone at intensity 0. */
export function fireflyPasses(look: Pick<FireflyLook, 'intensity' | 'radius' | 'coreShare'>): FireflyPass[] {
  const k = clamp(look.intensity, 0, 2), r = Math.max(1, look.radius), share = clamp(look.coreShare, 0.05, 0.5);
  return [
    { part: 'outer', size: r, blur: 1, opacity: clamp(0.16 * k, 0, 1), core: false },
    { part: 'inner', size: r * 0.45, blur: 0.85, opacity: clamp(0.42 * k, 0, 1), core: false },
    { part: 'core', size: Math.max(0.6, r * share), blur: 0.25, opacity: k <= 0 ? 0 : clamp(0.6 + 0.4 * Math.min(1, k), 0, 1), core: true },
  ];
}

/** The lights' share (0..1) for the Sun `altitudeDeg` over the horizon: 1 whatever the hour without `bySun`. */
export function fireflyNightShare(altitudeDeg: number, look: Pick<FireflyLook, 'bySun' | 'sunFrom' | 'sunGone'>): number {
  if (!look.bySun) return 1;
  const k = clamp((altitudeDeg - look.sunFrom) / Math.max(1e-6, look.sunGone - look.sunFrom), 0, 1);
  return Math.round((1 - k * k * (3 - 2 * k)) * 1000) / 1000;
}

/** A size in px by zoom: 30% of it at z10, all of it at z16, 1.6 times at z19 (a light seen from far is a dot). */
export const byZoom = (px: number): unknown[] => ['interpolate', ['linear'], ['zoom'], 10, Math.round(px * 0.3 * 100) / 100, 16, Math.round(px * 100) / 100, 19, Math.round(px * 1.6 * 100) / 100];

/** How many phase groups the points breathe in (a point's group = its id modulo this). */
export const TWINKLE_GROUPS = 4;

/** Each group's brightness factor at `seconds` on the clock: 1 - twinkle x (a raised cosine, the groups a quarter of
 *  a period apart). All 1 without a twinkle or for a visitor who asked for less motion: the lights stand still. */
export function twinkleFactors(seconds: number, look: Pick<FireflyLook, 'twinkle' | 'period'>, reducedMotion = false): number[] {
  const a = reducedMotion ? 0 : clamp(look.twinkle, 0, 0.6), period = Math.max(1, look.period);
  return Array.from({ length: TWINKLE_GROUPS }, (_, g) => (a === 0 ? 1 : Math.round((1 - a * (0.5 - 0.5 * Math.cos(((seconds / period) + g / TWINKLE_GROUPS) * 2 * Math.PI))) * 1000) / 1000));
}

/** An opacity as an expression by the point's group: `base` times the group's factor (a plain number when still). */
export function twinkleOpacity(base: number, factors: number[]): unknown {
  if (factors.every((f) => f === 1)) return base;
  const out: unknown[] = ['match', ['%', ['id'], TWINKLE_GROUPS]];
  factors.slice(0, -1).forEach((f, g) => out.push(g, Math.round(base * f * 1000) / 1000));
  out.push(Math.round(base * factors[factors.length - 1] * 1000) / 1000);
  return out;
}
