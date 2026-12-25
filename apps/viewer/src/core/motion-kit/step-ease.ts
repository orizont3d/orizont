// The motion kit, part 9: a step's own easing as a story writes it, `"ease"` on the step: a name (`settle`, `spring`
// and the camera's curves) or the four numbers of a cubic-bezier, with `"overshoot"` for a spring that is allowed to
// pass the target. Pure functions of time (nothing read from a clock), so the frame-by-frame export draws the same
// frame as Play. A step that states a number never overshoots.
import { EASE, cubicBezier } from '../ease';
import type { Bezier4, Story, StoryStep } from '../stories';
import { clamp01, easeAt, spring } from './ease';

/** The largest overshoot a spring may ask for, as a share of the move. */
export const MAX_OVERSHOOT = 0.3;

const NAMED = new Set(['camera', 'inOut', 'linear', 'in', 'out', 'cruise', 'settle', 'spring']);
const isBezier = (e: unknown): e is Bezier4 => Array.isArray(e) && e.length === 4 && e.every((v) => typeof v === 'number' && Number.isFinite(v));

/** Does this step put a number in front of the reader? A figure, a chart, a card or a callout with a value, or any
 *  line of its text with a digit or a {layer.stat} placeholder (they fill with a number). */
export function statesNumber(st: StoryStep): boolean {
  const s = st as unknown as Record<string, unknown>;
  if (s.figure || s.kitCard || s.chart || s.unitDots || s.chartGrow || s.featureCard) return true;
  if (Array.isArray(s.annotations) && s.annotations.some((a) => (a as { value?: unknown }).value !== undefined)) return true;
  const texts: unknown[] = [s.text, s.big, s.sub, s.use, s.eyebrow, ...(Array.isArray(s.short) ? s.short.map((x) => (x as { text?: unknown }).text) : [])];
  return texts.some((t) => t && typeof t === 'object' && Object.values(t as Record<string, unknown>).some((v) => typeof v === 'string' && /[0-9{]/.test(v)));
}

/** The overshoot a step really gets: what it asked for with `ease: 'spring'`, 0 on a step that states a number. */
export function stepOvershoot(st: StoryStep): number {
  if (st.ease !== 'spring' || !(typeof st.overshoot === 'number') || statesNumber(st)) return 0;
  return Math.max(0, Math.min(MAX_OVERSHOOT, st.overshoot));
}

/** The step's curve as a function 0..1 -> progress. `reduced` (reduced motion): no easing at all, the end state at once. */
export function stepEase(st: Pick<StoryStep, 'ease' | 'overshoot'> & Partial<StoryStep>, reduced = false): (x: number) => number {
  const e = st.ease;
  if (reduced) return (x) => (x >= 1 ? 1 : 0);
  if (isBezier(e)) {
    const f = cubicBezier(e[0], e[1], e[2], e[3]);
    // A custom curve on a step that states a number may not leave 0..1 on y (that is an overshoot too).
    return statesNumber(st as StoryStep) ? (x) => clamp01(f(x)) : f;
  }
  if (e === 'spring') return (x) => spring(x, { overshoot: stepOvershoot(st as StoryStep) });
  if (e === 'settle') return (x) => easeAt('settle', x);
  return EASE[(e as keyof typeof EASE) ?? 'camera'] ?? EASE.camera;
}

/** The rule's errors on a story (empty = fine), for the validator and the tests: a bad curve, a bad overshoot, an
 *  overshoot of any kind on a step that states a number. */
export function easeErrors(story: Pick<Story, 'steps'>): string[] {
  const out: string[] = [];
  story.steps.forEach((st, i) => {
    const at = `step ${i + 1}`, e = st.ease;
    if (e !== undefined && !isBezier(e) && !NAMED.has(e as string)) out.push(`${at}: unknown ease`);
    if (Array.isArray(e)) {
      if (!isBezier(e)) out.push(`${at}: ease needs four numbers`);
      else {
        if (e[0] < 0 || e[0] > 1 || e[2] < 0 || e[2] > 1) out.push(`${at}: ease x1 and x2 must be in 0..1`);
        if (statesNumber(st) && (e[1] < 0 || e[1] > 1 || e[3] < 0 || e[3] > 1)) out.push(`${at}: ease y values outside 0..1 overshoot on a step that states a number`);
      }
    }
    if (st.overshoot !== undefined) {
      if (typeof st.overshoot !== 'number' || !(st.overshoot >= 0 && st.overshoot <= MAX_OVERSHOOT)) out.push(`${at}: overshoot must be 0..${MAX_OVERSHOOT}`);
      else if (e !== 'spring') out.push(`${at}: overshoot needs ease "spring"`);
      else if (st.overshoot > 0 && statesNumber(st)) out.push(`${at}: overshoot on a step that states a number`);
    }
  });
  return out;
}
