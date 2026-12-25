// The building taken apart by floors. The interior's floors (three/indoor-layer.ts, at
// their schematic heights, core/indoor.ts) move apart on the vertical axis, each floor `gap` metres more from the
// ground floor per level (the basements down, the upper floors up), and back together: a button in the interior's
// panel ("Take the floors apart" / "Put them back"), over FLOORS_APART.seconds on the animation clock, at once under
// reduced motion; in a clip, a step's `floorsApart` (seconds into the step) takes them apart on the clip's clock.
// The entrances (OSM entrance=*, pipeline/sources/indoor_osm.py) are red arrows pointing down onto them, on their floor
// (on the street's floor where OSM gives none); only where the interior is mapped, nothing guessed.
import { animSeconds } from './anim-clock';
import type { Story } from './stories';
import type { IndoorFeature } from './indoor';
import { stepAt } from './video-timeline';

export const FLOORS_APART = {
  /** Metres added between two floors when fully apart (the floors stand FLOOR_M = 5 m apart together). */
  gap: 12,
  /** Seconds the floors take to come apart or back. */
  seconds: 1.2,
} as const;

const smooth = (x: number) => { const k = Math.max(0, Math.min(1, x)); return k * k * (3 - 2 * k); };

/** The live state: from how far apart, to how far, since when (animation seconds), at once or not. */
let live = { from: 0, to: 0, at: 0, instant: false };
/** The clip's say (Play and the export, on the clip's clock): overrides the live state while not null. */
let clip: number | null = null;
const listeners = new Set<() => void>();
const notify = () => { for (const f of listeners) f(); };

/** How far apart the floors are now (0 together, 1 apart). */
export function floorsApartAt(now = animSeconds()): number {
  if (clip !== null) return clip;
  if (live.instant) return live.to;
  return live.from + (live.to - live.from) * smooth((now - live.at) / FLOORS_APART.seconds);
}

/** Whether the floors are still moving (the layer keeps drawing until they stop). */
export const floorsMoving = (now = animSeconds()) => clip === null && !live.instant && now - live.at < FLOORS_APART.seconds && live.from !== live.to;

/** The button: take the floors apart (true) or put them back (false), from where they are now; `instant` (reduced
 *  motion) jumps. */
export function setFloorsApart(apart: boolean, instant = false, now = animSeconds()) {
  live = { from: floorsApartAt(now), to: apart ? 1 : 0, at: now, instant };
  notify();
}

/** Whether the floors are apart or going apart (the button's pressed state). */
export const floorsApartWanted = () => live.to === 1;

export function setFloorsClip(k: number | null) {
  if (k === clip) return;
  clip = k;
  notify();
}

/** Called when the floors' state changes (the layer asks the map for a frame). */
export function onFloorsApart(f: () => void): () => void {
  listeners.add(f);
  return () => { listeners.delete(f); };
}

/** The extra height of a floor at `level` when the floors are `k` apart, in metres. */
export const floorLift = (level: number, k: number, gap: number = FLOORS_APART.gap) => level * gap * k || 0;

/** The floors in a clip at `t`: null for a clip where no step takes them apart (the live state stays); else on the
 *  step that asks (`floorsApart`: seconds into the step), rising over FLOORS_APART.seconds and staying apart to the
 *  step's end (0 on every other step). `still` (reduced motion): apart at once. */
export function floorsInClip(s: Story, t: number, still = false): number | null {
  if (!s.steps.some((st) => st.floorsApart !== undefined)) return null;
  const { i, start } = stepAt(s, t);
  const at = s.steps[i].floorsApart;
  if (at === undefined) return 0;
  const u = t - start - at;
  if (still) return u >= 0 ? 1 : 0;
  return smooth(u / FLOORS_APART.seconds);
}

/** The floors of an interior for its list: each level with how many spaces it has and their names (sorted, bottom up). */
export function floorList(features: (IndoorFeature & { properties: { name?: string | null } })[]): { level: number; count: number; names: string[] }[] {
  const by = new Map<number, { count: number; names: Set<string> }>();
  for (const f of features) for (const l of f.properties.levels ?? []) {
    const e = by.get(l) ?? { count: 0, names: new Set<string>() };
    e.count++;
    if (f.properties.name) e.names.add(f.properties.name);
    by.set(l, e);
  }
  return [...by.entries()].sort((a, b) => a[0] - b[0]).map(([level, e]) => ({ level, count: e.count, names: [...e.names].sort() }));
}

/** The entrances to draw (OSM entrance=*, kind 'entrance', points): where, on which floor (the street's, 0, where OSM
 *  gives none); the arrow points down onto it (which way is in is not in the data). */
export function entrancesOf(features: IndoorFeature[]): { at: [number, number]; level: number }[] {
  return features
    .filter((f) => f.properties.kind === 'entrance' && f.geometry.type === 'Point')
    .map((f) => ({ at: f.geometry.coordinates as [number, number], level: f.properties.levels?.[0] ?? 0 }));
}

/** For tests: the live state back to together. */
export function resetFloors() { live = { from: 0, to: 0, at: 0, instant: false }; clip = null; }
