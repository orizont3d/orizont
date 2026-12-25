// The entry in two beats: the camera lands, holds about a second, and only then does the step's data start (the
// asphalt sinking, the green spreading, the square drawing). Never a camera move and a data entrance at once. A
// step's data windows are the `[from, to]` seconds of its effects (DATA_KEYS, e.g. fx.parkGrow.sink / grow / spread
// / square); `withDataDelay` moves each step's windows later, together and only as much as needed, so the earliest
// starts DATA_DELAY seconds after the landing, and squeezes them (never stretches) to end READ seconds before the
// step does. Pure: a clip in, a clip out (the same object when nothing moves), and the findings for the audit.
// Reduced motion: the windows are the same times, the effects already show their states without motion.
import type { Story, StoryStep } from './stories';
import { cameraAt, landsAt } from './video-timeline';

const same = (a: readonly number[], b: readonly number[]) => a.every((v, k) => Math.abs(v - b[k]) < 1e-9);

/** Seconds into step i when the camera really lands: the first moment from which it stands where it stands at the
 *  nominal landing (0 when it does not fly: the same view, a cut, a dissolve). */
export function landedAt(clip: Story, i: number): number {
  const start = clip.steps.slice(0, i).reduce((a, st) => a + st.duration, 0), nominal = landsAt(clip, i);
  if (nominal <= 0) return 0;
  const end = cameraAt(clip, start + nominal);
  let u = nominal;
  for (let k = Math.ceil(nominal * 60); k >= 0; k--) { const x = k / 60; if (!same(cameraAt(clip, start + x), end)) break; u = x; }
  return u;
}

/** Seconds the landed frame holds before the data starts (R3: "about a second"). */
export const DATA_DELAY = 1;
/** Seconds the finished state stays on screen before the step ends. */
export const READ = 0.5;
/** The fx fields that are data windows, `[from, to]` seconds into the step. */
export const DATA_KEYS = ['sink', 'grow', 'spread', 'square', 'reveal', 'rise', 'draw', 'fill'] as const;

type Win = [number, number];
const isWin = (v: unknown): v is Win => Array.isArray(v) && v.length === 2 && v.every((x) => typeof x === 'number') && v[0] <= v[1];

/** Every data window of a step: the effect, the key and the window. */
export function windowsOf(st: StoryStep): { fx: string; key: string; win: Win }[] {
  const out: { fx: string; key: string; win: Win }[] = [];
  for (const [fx, look] of Object.entries((st.fx ?? {}) as Record<string, unknown>)) {
    if (!look || typeof look !== 'object' || (look as { enabled?: boolean }).enabled === false) continue;
    for (const key of DATA_KEYS) { const w = (look as Record<string, unknown>)[key]; if (isWin(w)) out.push({ fx, key, win: w }); }
  }
  return out;
}

/** The shift and squeeze for step i: windows start at `from` (the landing + delay) at the earliest, end by `by`. */
export function planOf(clip: Story, i: number, delay = DATA_DELAY): { shift: number; scale: number; from: number; by: number } | null {
  const st = clip.steps[i], wins = windowsOf(st);
  if (!wins.length) return null;
  const first = Math.min(...wins.map((w) => w.win[0])), last = Math.max(...wins.map((w) => w.win[1]));
  const from = landedAt(clip, i) + delay, by = st.duration - READ;
  const shift = Math.max(0, from - first);
  if (shift === 0) return { shift: 0, scale: 1, from, by };
  // Squeezed around the new start so the last window ends by `by` (never stretched).
  const span = last - first, room = by - (first + shift);
  const scale = span > 0 ? Math.min(1, Math.max(0, room) / span) : 1;
  return { shift, scale, from, by };
}

/** The clip with its data entering after each landing (the same object when no step changes). */
export function withDataDelay<S extends Story>(clip: S, delay = DATA_DELAY): S {
  let changed = false;
  const steps = clip.steps.map((st, i) => {
    const p = planOf(clip, i, delay);
    if (!p || p.shift === 0) return st;
    const wins = windowsOf(st), first = Math.min(...wins.map((w) => w.win[0])), at = first + p.shift;
    const fx = { ...(st.fx as Record<string, unknown>) };
    for (const w of wins) {
      const look = { ...(fx[w.fx] as Record<string, unknown>) };
      const map = (x: number) => +(at + (x - first) * p.scale).toFixed(3);
      look[w.key] = [map(w.win[0]), map(w.win[1])];
      fx[w.fx] = { ...(fx[w.fx] as object), ...look };
    }
    changed = true;
    return { ...st, fx } as StoryStep;
  });
  return changed ? { ...clip, steps } : clip;
}

/** The steps whose data starts before the camera has landed and held (the rule as a check), with the shift needed. */
export function dataDelayFindings(clip: Story, delay = DATA_DELAY): { step: number; lands: number; starts: number; shift: number; squeezed: boolean }[] {
  return clip.steps.flatMap((st, i) => {
    const p = planOf(clip, i, delay);
    if (!p || p.shift === 0) return [];
    return [{ step: i + 1, lands: +landedAt(clip, i).toFixed(2), starts: +Math.min(...windowsOf(st).map((w) => w.win[0])).toFixed(2), shift: +p.shift.toFixed(2), squeezed: p.scale < 1 }];
  });
}
