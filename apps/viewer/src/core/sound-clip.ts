// What the sound modules show at a moment of the clip, on the clip's own clock (Play and the export alike).
//  - a threshold that sweeps down the ramp (fx.soundSweep: the streets light up class by class, loud first; in steps
//    with reduced motion);
//  - some streets set apart, the others dimmed (fx.soundEmph: the loud roads and the railway, or the quieter ones);
//  - the agreement's categories one at a time (fx.agreeReveal);
//  - the split view (fx.soundSplit: our estimate on the left, the official Ln bands on the right, the dividing line
//    moving on the clock; at 50 % and still with reduced motion).
import type { Story } from './stories';
import { animProgress } from './sound-particles';

export interface OfficialState { indicator: 'Ln' | 'Lzsn'; at: number; label?: { en: string; ro: string } }
export interface SoundEmph { min?: number; below?: number; rail?: boolean; dim: number }
export interface SoundFrame {
  official: 'Ln' | 'Lzsn' | null;
  quietBelow: number | null;
  /** The sweep: only the streets at or above this level drawn (and the legend's marker on it). */
  sweepMin?: number | null;
  /** The streets set apart (the others at `dim` of their opacity). */
  emph?: SoundEmph | null;
  /** The official bands at or above this level set apart (the others dimmed). */
  officialMin?: number | null;
  /** The agreement's categories drawn so far (all when absent). */
  agree?: string[] | null;
  /** The split view: where the dividing line stands, 0 (left edge) to 1 (right edge). */
  split?: number | null;
  /** The cloud's night to day progress (0..1), counted from the camera's landing on the step (fx.soundCity). */
  cloudK?: number | null;
}

const ROAD = ['trunk', 'primary', 'secondary', 'tertiary', 'residential', 'motorway'];
/** The roads the "quieter" filter keeps (the rail, the tram, the paths and the runway are never "quiet streets"). */
export const QUIET_CLASSES = ROAD;
/** The agreement's categories, in the order they come in (the two "agree" first). */
export const AGREE_ORDER = ['both_quiet', 'neither', 'official_only', 'ours_only'];

const ease = (k: number) => { const x = Math.min(1, Math.max(0, k)); return x * x * (3 - 2 * x); };

interface SoundFx {
  officialNoise?: { enabled?: boolean; states?: OfficialState[]; min?: number };
  quietStreets?: { enabled?: boolean; below?: number };
  soundSweep?: { from?: number; to?: number; at?: number; seconds?: number };
  soundEmph?: { min?: number; below?: number; rail?: boolean; dim?: number };
  agreeReveal?: { at?: number; every?: number; order?: string[] };
  soundSplit?: { from?: number; to?: number; at?: number; seconds?: number };
  soundCity?: { from?: number; to?: number; seconds?: number };
}

/** The sweep's level `u` seconds into its step: from `from` down to `to` dB; with reduced motion in 10 dB steps. */
export function sweepAt(f: NonNullable<SoundFx['soundSweep']>, u: number, reduced = false): number {
  const from = f.from ?? 75, to = f.to ?? 45, at = f.at ?? 0.4, seconds = f.seconds ?? 3;
  const k = seconds > 0 ? Math.min(1, Math.max(0, (u - at) / seconds)) : 1;
  if (reduced) {
    const n = Math.max(1, Math.round(Math.abs(from - to) / 10));
    return from + (to - from) * (Math.min(n, Math.floor(k * (n + 1))) / n);
  }
  return Math.round(from + (to - from) * k);
}

/** The split's line `u` seconds in: from `from` to `to` (shares of the width), eased; 50 % and still if reduced. */
export function splitAt(f: NonNullable<SoundFx['soundSplit']>, u: number, reduced = false): number {
  if (reduced) return 0.5;
  const from = f.from ?? 1, to = f.to ?? 0.5, at = f.at ?? 0.5, seconds = f.seconds ?? 2.5;
  const k = seconds > 0 ? (u - at) / seconds : 1;
  return from + (to - from) * ease(k);
}

export function soundAt(s: Pick<Story, 'steps'>, t: number, reduced = false): SoundFrame | null {
  let start = 0;
  for (const st of s.steps) {
    const last = st === s.steps[s.steps.length - 1];
    if (t < start + st.duration || last) {
      const fx = (st.fx ?? {}) as SoundFx;
      const u = Math.max(0, t - start);
      // what waits for the camera (the split, the agreement, the cloud) counts from its landing: a clip's step carries
      // its flight (`fly`, video-timeline.ts), a story's step none
      const landed = Math.max(0, u - (st.fly ?? 0));
      const states = fx.officialNoise?.enabled ? [...(fx.officialNoise.states ?? [])].sort((a, b) => a.at - b.at) : [];
      // the first state from the step's start (none drawn before it would leave the layer as its variant says)
      const now = states.filter((x) => x.at <= u).at(-1) ?? states[0];
      const official = now ? now.indicator : null;
      const quietBelow = fx.quietStreets?.enabled ? (fx.quietStreets.below ?? 53) : null;
      const r: SoundFrame = { official, quietBelow };
      if (fx.soundSweep) r.sweepMin = sweepAt(fx.soundSweep, u, reduced);
      if (fx.soundEmph) r.emph = { min: fx.soundEmph.min, below: fx.soundEmph.below, rail: fx.soundEmph.rail, dim: fx.soundEmph.dim ?? 0.15 };
      if (fx.officialNoise?.enabled && typeof fx.officialNoise.min === 'number') r.officialMin = fx.officialNoise.min;
      if (fx.agreeReveal) {
        const order = fx.agreeReveal.order ?? AGREE_ORDER, at = fx.agreeReveal.at ?? 0.3, every = fx.agreeReveal.every ?? 1;
        r.agree = reduced ? order : order.slice(0, Math.max(1, Math.min(order.length, 1 + Math.floor((landed - at) / every))));
      }
      if (fx.soundSplit) r.split = splitAt(fx.soundSplit, landed, reduced);
      if (fx.soundCity && typeof fx.soundCity.from === 'number') r.cloudK = animProgress(landed, fx.soundCity.seconds ?? 10, reduced);
      const any = official || quietBelow !== null || r.sweepMin != null || r.emph || r.agree || r.split != null || r.cloudK != null;
      return any ? r : null;
    }
    start += st.duration;
  }
  return null;
}

let current: SoundFrame | null = null;
let listener: ((r: SoundFrame | null) => void) | null = null;
/** Sent only when it changes. */
export function setSound(r: SoundFrame | null) {
  if (JSON.stringify(r) === JSON.stringify(current)) return;
  const had = current?.split != null;
  current = r; listener?.(r);
  if ((r?.split != null) !== had) for (const fn of splitWatchers) fn(r?.split != null);
}
const splitWatchers = new Set<(on: boolean) => void>();
/** Told when the split view comes and goes (the app's slider shows only then). */
export function watchSplit(fn: (on: boolean) => void) { splitWatchers.add(fn); return () => { splitWatchers.delete(fn); }; }
export function onSound(fn: ((r: SoundFrame | null) => void) | null) { listener = fn; if (fn) fn(current); }
export const soundNow = () => current;

// The split's line moved by hand (the app's slider, keyboard or pointer): wins over the clock while the split shows.
let splitHand: number | null = null;
let handListener: (() => void) | null = null;
export function setSplitHand(x: number | null) { splitHand = x === null ? null : Math.min(1, Math.max(0, x)); handListener?.(); }
export const splitHandNow = () => splitHand;
export function onSplitHand(fn: (() => void) | null) { handListener = fn; }
/** The line where it is drawn: the hand's when set, the clock's otherwise. */
export const splitShown = (r: SoundFrame | null) => (r?.split == null ? null : splitHand ?? r.split);
