// The motion kit, part 4: the text animator. A text enters unit by unit (character or word), each unit fading in and
// rising a little into its place, staggered. The whole text stays one readable string for assistive technology
// (`label`): the units are only how it is drawn. The reading-speed rule (core/reading.ts) is kept: the entrance is
// over within the time a reader needs to find the text (CUE_MIN) and never slower than the reading speed (READ_CPS),
// so no step needs more time because its text is animated. Pure: `age` seconds in, the units' look out.
import { CUE_MIN, READ_CPS } from '../reading';
import { easeAt, progressAt, type MotionEase } from './ease';

export type TextBy = 'char' | 'word';
export interface TextAnimLook {
  enabled: boolean;
  by: TextBy;
  /** Seconds between two units' starts (shortened when the text is long: see `textTiming`). */
  each: number;
  /** Seconds one unit takes to come in. */
  seconds: number;
  /** How far below its place a unit starts, in text sizes (0 = a plain fade). */
  rise: number;
  ease: MotionEase;
}
export const TEXT_ANIM: TextAnimLook = { enabled: false, by: 'char', each: 0.03, seconds: 0.3, rise: 0.35, ease: 'out' };

export interface TextUnit { text: string; /** the unit's first character in the line */ start: number; /** its place in the entrance's order, over all the lines; -1 for white space */ order: number }

/** A line cut into units: characters (by code point, so an accented letter or an emoji stays whole) or words; the
 *  white space between them is kept as units that are not animated, so the units joined give the line back. */
export function splitUnits(line: string, by: TextBy, firstOrder = 0): TextUnit[] {
  const parts = by === 'word' ? line.split(/(\s+)/).filter((p) => p !== '') : Array.from(line);
  const out: TextUnit[] = [];
  let start = 0, order = firstOrder;
  for (const p of parts) {
    out.push({ text: p, start, order: /^\s+$/.test(p) ? -1 : order++ });
    start += p.length;
  }
  return out;
}

/** The entrance's timing for `n` animated units: the stagger shortened so the last unit is in place within CUE_MIN
 *  seconds and the units arrive at least as fast as the text is read. */
export function textTiming(n: number, look: Partial<TextAnimLook> = {}, by: TextBy = look.by ?? TEXT_ANIM.by): { each: number; seconds: number; total: number } {
  const seconds = Math.min(Math.max(0, look.seconds ?? TEXT_ANIM.seconds), CUE_MIN / 2);
  // a word is about six characters with its space: the reading speed in units a second
  const fastest = by === 'word' ? 6 / READ_CPS : 1 / READ_CPS;
  let each = Math.min(Math.max(0, look.each ?? TEXT_ANIM.each), fastest);
  if (n > 1 && each * (n - 1) + seconds > CUE_MIN) each = (CUE_MIN - seconds) / (n - 1);
  return { each, seconds, total: n > 0 ? each * Math.max(0, n - 1) + seconds : 0 };
}

export interface UnitLook { text: string; start: number; alpha: number; /** the unit's offset below its place, in text sizes */ dy: number }
export interface TextFrame { /** the whole text, for an aria-label */ label: string; lines: UnitLook[][]; /** true once every unit is in place */ done: boolean }

/** The lines' units at `age` seconds since the text started to enter. Reduced motion: the end state at once. */
export function textAt(lines: string[], age: number, look: Partial<TextAnimLook> = {}, reduced = false): TextFrame {
  const by = look.by ?? TEXT_ANIM.by, rise = look.rise ?? TEXT_ANIM.rise;
  let order = 0;
  const split = lines.map((ln) => { const u = splitUnits(ln, by, order); order += u.filter((x) => x.order >= 0).length; return u; });
  const t = textTiming(order, look, by);
  const still = reduced || age >= t.total;
  return {
    label: lines.join(' '),
    done: still,
    lines: split.map((units) => units.map((u) => {
      if (still || u.order < 0) return { text: u.text, start: u.start, alpha: 1, dy: 0 };
      const k = easeAt(look.ease ?? TEXT_ANIM.ease, progressAt(age, u.order * t.each, t.seconds));
      return { text: u.text, start: u.start, alpha: Math.min(1, Math.max(0, k)), dy: (1 - k) * rise };
    })),
  };
}
