import type { LocPlace } from './loc-place';

/** `nearest`: the spatial index is still to answer, has answered (a town, or none within 15 km), or could not be read. */
export type NearestState = 'pending' | 'done' | 'failed';
export interface HeldLoc { lp: LocPlace; nearest: NearestState }

const held = new Map<string, HeldLoc>();
let version = 0;
const subs = new Set<() => void>();
/** For useSyncExternalStore: a new version each time a point's place is put or replaced. */
export const subscribeLoc = (fn: () => void) => { subs.add(fn); return () => { subs.delete(fn); }; };
export const locVersion = () => version;
export const heldLoc = (id: string | null | undefined): HeldLoc | null => (id ? held.get(id) ?? null : null);
/** Puts a point's place in the store and tells the subscribers (core/loc-open.ts putLocPlace calls it). */
export function holdLoc(id: string, h: HeldLoc): void {
  held.set(id, h);
  version++;
  for (const fn of subs) fn();
}
