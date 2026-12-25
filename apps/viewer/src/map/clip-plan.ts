// The clip's steps scanned once for the effects each
// step turns on. A shared Three layer whose effect is off on this step but on again on a later step of the same clip is
// hidden (MapLibre's visibility, its GPU state kept), not removed: removing it releases its renderer (three/renderers.ts)
// and the next step rebuilt it from scratch, which showed as pop-in. Leaving the story (no plan) or a step after which no
// later step uses the effect still removes it, so the memory does not grow again.
import type { Map as MLMap } from 'maplibre-gl';

type StepLike = { fx?: Record<string, unknown> | null } | null | undefined;

/** The effects a step's fx turns on: an object without `enabled: false` (fx.extrusion: with its shader), or 'on' / true. */
export function fxOnIn(fx: Record<string, unknown> | null | undefined): Set<string> {
  const on = new Set<string>();
  for (const [k, v] of Object.entries(fx ?? {})) {
    if (v === true || v === 'on') on.add(k);
    else if (v && typeof v === 'object' && !Array.isArray(v)) {
      const o = v as { enabled?: unknown; shader?: unknown };
      if (k === 'extrusion' ? o.shader === true : o.enabled !== false) on.add(k);
    }
  }
  return on;
}

export const planOf = (steps: readonly StepLike[]): Set<string>[] => steps.map((s) => fxOnIn(s?.fx ?? undefined));

/** Does a step after `index` turn `key` on? */
export function usedLater(plan: readonly Set<string>[], index: number, key: string): boolean {
  for (let j = index + 1; j < plan.length; j++) if (plan[j].has(key)) return true;
  return false;
}

let current: { plan: Set<string>[]; index: number } | null = null;
const planned = new WeakMap<readonly StepLike[], Set<string>[]>();
/** The story's steps and the step shown (null off a story). Set by the app before the step's theme reaches the map. */
export function setClip(steps: readonly StepLike[] | null | undefined, index: number) {
  if (!steps || !steps.length) { current = null; return; }
  let plan = planned.get(steps);
  if (!plan) { plan = planOf(steps); planned.set(steps, plan); }
  current = { plan, index };
}
/** Is any of the keys used by a later step of the clip being played? */
export const keptForLater = (...keys: string[]) => !!current && keys.some((k) => usedLater(current!.plan, current!.index, k));

type VisMap = Pick<MLMap, 'getLayer' | 'setLayoutProperty' | 'getLayoutProperty'>;
/** The effect is off on this step: hidden when a later step uses it again, otherwise `drop` (remove and forget). */
export function hideOrDrop(m: VisMap, id: string, keys: string | string[], drop: () => void): 'hidden' | 'dropped' {
  if (m.getLayer(id) && keptForLater(...(Array.isArray(keys) ? keys : [keys]))) {
    if (m.getLayoutProperty(id, 'visibility') !== 'none') m.setLayoutProperty(id, 'visibility', 'none');
    return 'hidden';
  }
  drop();
  return 'dropped';
}
/** The effect is on again: a hidden layer shown (no rebuild). */
export function showKept(m: VisMap, id: string) {
  if (m.getLayer(id) && m.getLayoutProperty(id, 'visibility') === 'none') m.setLayoutProperty(id, 'visibility', 'visible');
}

type StyleLike = { sources?: Record<string, unknown>; terrain?: unknown; [k: string]: unknown };
/** setStyle's transformStyle at a theme's basemap swap: the sources of the old style that the new one does not name
 *  (the place's own, added by the app) and its terrain carried over, so the diff keeps their tiles and the relief. */
export function carryOwn<T extends StyleLike>(prev: StyleLike | undefined, next: T): T {
  if (!prev) return next;
  const sources = { ...(next.sources ?? {}) };
  // only the place's data and the relief (their tiles are what the 3D layers read): the effects' own sources (fx:*,
  // three:*) are added again with their layers, and carrying them made "Source ... already exists"
  for (const [id, src] of Object.entries(prev.sources ?? {})) if (!(id in sources) && !id.startsWith('fx:') && !id.startsWith('three:') && !id.startsWith('od-fx')) sources[id] = src;
  const out = { ...next, sources } as T;
  if (prev.terrain && !next.terrain && (prev.terrain as { source?: string }).source! in sources) (out as StyleLike).terrain = prev.terrain;
  return out;
}
