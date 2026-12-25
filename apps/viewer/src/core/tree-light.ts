import { SWITCH_OFF } from './tree-bloom';
/** The parts of a step's `treeOrder` look the crowns' timing reads. */
export interface CrownsLook { seconds: number; ids: number[]; crowns: number; crownsAt: number | false; first?: unknown; order?: string }

/** When the satellite-estimated crowns start coming in (seconds into the step): Infinity when the step holds them
 *  back, 0 when nothing of the order runs (the map as it always is). */
export function crownsStart(look: CrownsLook): number {
  const sweeps = look.seconds > 0 && look.ids.length >= 2;
  return look.crownsAt === false ? Infinity : look.crownsAt >= 0 ? look.crownsAt : sweeps ? look.seconds : 0;
}

/** How much of their paint the crowns show `s` seconds into a step with this look (0 hidden .. 1 whole), as
 *  map/tree-order.ts draws them; the clip's source line reads the same (core/clip-credits.ts). */
export function crownsAlpha(look: CrownsLook, s: number): number {
  const at = crownsStart(look);
  const sweeps = look.seconds > 0 && look.ids.length >= 2;
  // The first point's step keeps the crowns of the overview when it says so (crownsAt 0).
  if (!sweeps && (!look.first || look.crownsAt === 0) && at <= 0) return 1;
  // The radial leaf-out's switch-off takes the crowns with the mapped trees (in since the overview).
  if (look.order === 'radial' && at === Infinity && s < SWITCH_OFF) { const k = Math.max(0, s / SWITCH_OFF); return 1 - k * k * (3 - 2 * k); }
  return at === Infinity ? 0 : Math.min(1, Math.max(0, (s - at) / Math.max(0.001, look.crowns)));
}

/** A pinned tree of the clip's first point (`first`): it comes in at `at` seconds into the step, over `fade`
 *  seconds, from `floor` (0: unlit until then). */
export interface Pin { id: string; at: number; fade: number; floor: number }
/** Seconds a neighbour of the first point takes to come in: the first point itself is lit within 0.3 s, so the
 *  clip's first frames already show it (the platforms' muted autoplay and preview show frame 0). */
export const PIN_FADE = 0.6, FIRST_FADE = 0.3;

/** How lit a pinned tree is `s` seconds into the step (0..1). */
export const pinAlpha = (s: number, p: Pick<Pin, 'at' | 'fade' | 'floor'>) => p.floor + (1 - p.floor) * Math.min(1, Math.max(0, (s - p.at) / p.fade));

/** The first point and its `near` neighbours (ids, nearest first) as pins: the first at `at` (FIRST_FADE), the others
 *  spread from `from` to `to` (PIN_FADE), each holding `faint` (the alley faintly lit from frame 0) before. A
 *  step that names them with no moment keeps them lit from its first frame (the step after the one that lit them, a cut
 *  that opens there): they never blink out at the change of step. */
export function pinsOf(first: { id: string; at?: number; from?: number; to?: number; faint?: number }, near: string[]): Pin[] {
  if (first.at === undefined && first.from === undefined && first.to === undefined) return [first.id, ...near].map((id) => ({ id, at: 0, fade: FIRST_FADE, floor: 1 }));
  const from = first.from ?? 0, to = first.to ?? from, faint = Math.min(1, Math.max(0, first.faint ?? 0));
  return [{ id: first.id, at: first.at ?? 0, fade: FIRST_FADE, floor: 0 },
    ...near.map((id, i) => ({ id, at: from + ((to - from) * i) / Math.max(1, near.length - 1), fade: PIN_FADE, floor: faint }))];
}

/** The clip's establishing shot (`opening`): every mapped tree in, as the leaf-out leaves them,
 *  held `hold` seconds, then going back over `back` seconds (smoothstep), so the story starts again from the first
 *  point. null: no opening on this step. */
export function openingAlpha(o: { hold: number; back: number } | null | undefined, s: number): number | null {
  if (!o) return null;
  const k = Math.min(1, Math.max(0, (s - o.hold) / Math.max(0.001, o.back)));
  return 1 - k * k * (3 - 2 * k);
}
