// Pure helpers of the three hazard chart forms: the magnitude dot plot, the travel-time curves and the
// circular time chart of events. No React, no DOM: the drawing (ui/ChartHazards.tsx) and the tests share these.

/** Magnitude dot plot: the three bands in the order they are drawn (final values, initial estimates, phone alerts). */
export const DOT_BANDS = ['final', 'initial', 'alert'] as const;
export type DotKind = (typeof DOT_BANDS)[number];

export interface QuakeDot { agency: string; type: string; value: number; kind: DotKind; status: 'V' | 'P'; range?: [number, number] | null; label: { ro: string; en: string } }

/** The magnitude axis: about 5.0 to 7.0 in steps of 0.5, widened to whole halves when a value or a range falls outside.
 *  A dot plot need not start at zero (the axis says so in its label). */
export function magAxis(dots: QuakeDot[]): { lo: number; hi: number; ticks: number[] } {
  const all = dots.flatMap((d) => [d.value, ...(d.range ?? [])]);
  const lo = Math.min(5, Math.floor(Math.min(...all, 5) * 2) / 2), hi = Math.max(7, Math.ceil(Math.max(...all, 7) * 2) / 2);
  const ticks: number[] = [];
  for (let m = lo; m <= hi + 1e-9; m += 0.5) ticks.push(Math.round(m * 10) / 10);
  return { lo, hi, ticks };
}

/** The dots of a band, in the order the data gives them (never sorted by value or time, never averaged). */
export const bandOf = (dots: QuakeDot[], kind: DotKind) => dots.filter((d) => d.kind === kind);

/** Seconds between the two waves at a city, rounded as the title says it ("20 s"). */
export const sMinusP = (p: number, s: number) => Math.round(s - p);

/** The distance (km) at which a curve (`x` km, `t` seconds, both rising) reaches `time`; null outside the curve. */
export function distanceAt(x: number[], t: number[], time: number): number | null {
  for (let i = 1; i < t.length; i++) {
    if (time >= t[i - 1] && time <= t[i]) {
      const f = t[i] === t[i - 1] ? 0 : (time - t[i - 1]) / (t[i] - t[i - 1]);
      return x[i - 1] + f * (x[i] - x[i - 1]);
    }
  }
  return null;
}

/** Area law of the circular chart: the dot's AREA grows x 10^(1/2) = 3.16 per magnitude unit, so the radius grows
 *  x 10^(1/4) per unit. `r4` is the radius of a magnitude 4. The legend draws its circles from this same function. */
export const AREA_PER_MAG = Math.sqrt(10);
export const magRadius = (mag: number, r4: number) => r4 * Math.pow(AREA_PER_MAG, (mag - 4) / 2);

/** A date as a fractional year (2026-11-18 -> 2026.88), UTC. NaN for text that is not a date. */
export function yearFraction(date: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(date);
  if (!m) return NaN;
  const y = +m[1], t = Date.UTC(y, +m[2] - 1, +m[3]), a = Date.UTC(y, 0, 1), b = Date.UTC(y + 1, 0, 1);
  return y + (t - a) / (b - a);
}

/** Angle in radians from the top, clockwise, of a fractional year on the span; null outside it. */
export function spanAngle(year: number, span: [number, number]): number | null {
  if (!Number.isFinite(year) || year < span[0] - 1e-9 || year > span[1] + 1e-9) return null;
  return ((year - span[0]) / Math.max(1e-9, span[1] - span[0])) * 2 * Math.PI;
}

/** Radius from the depth: inner = shallower, 60 km at `rIn` to 200 km at `rOut` (clamped). */
export const DEPTH_RANGE: [number, number] = [60, 200];
export const depthRadius = (depth: number, rIn: number, rOut: number) => rIn + (Math.min(DEPTH_RANGE[1], Math.max(DEPTH_RANGE[0], depth)) - DEPTH_RANGE[0]) / (DEPTH_RANGE[1] - DEPTH_RANGE[0]) * (rOut - rIn);

/** The decades inside the span, for the ticks (1980, 1990, ...). */
export function decades(span: [number, number]): number[] {
  const out: number[] = [];
  for (let y = Math.ceil(span[0] / 10) * 10; y <= span[1]; y += 10) out.push(y);
  return out;
}

/** The pulse of the latest event: the ring's size and strength at phase 0..1 (a ring that grows and fades). */
export const PULSE_PERIOD_MS = 1800;
/** WCAG 2.2.2: what moves on its own stops after 5 s, leaving the static ring. */
export const PULSE_STOP_MS = 5000;
export const pulseRing = (phase: number, r: number) => ({ r: r + 3 + phase * 14, opacity: Math.max(0, 1 - phase) * 0.9 });
